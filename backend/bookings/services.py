from datetime import datetime, timedelta
from decimal import Decimal
from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from catalog.models import Workplace
from masters.models import Master, MasterAbsence, MasterService, WorkSchedule
from .models import Booking, BookingHistory, BookingService
from .exceptions import BookingConflictError

BOOKING_WINDOW_DAYS = 90
SLOT_STEP = timedelta(minutes=15)

ACTIVE_BOOKING_STATUSES = (
    Booking.Status.NEW,
    Booking.Status.CONFIRMED,
    Booking.Status.IN_PROGRESS,
)


def make_datetime(day, current_time):
    value = datetime.combine(day, current_time)

    if settings.USE_TZ:
        return timezone.make_aware(value)

    return value


def validate_workplace_for_services(workplace, services):
    incompatible_services = [
        service.name
        for service in services
        if (
            service.required_workplace_type != "any"
            and service.required_workplace_type
            != workplace.workplace_type
        )
    ]

    if incompatible_services:
        raise ValidationError(
            {
                "workplace": (
                    "Рабочее место не подходит для услуг: "
                    + ", ".join(incompatible_services)
                )
            }
        )


def calculate_services(master, services):
    if not services or any(not service.is_active for service in services):
        raise ValidationError({"service_ids": "Выберите доступную услугу."})

    service_ids = [service.id for service in services]

    if len(service_ids) != len(set(service_ids)):
        raise ValidationError(
            {"service_ids": "Одну и ту же услугу нельзя добавить дважды."}
        )

    master_services = {
        item.service_id: item
        for item in MasterService.objects.select_related("service").filter(
            master=master,
            service_id__in=service_ids,
        )
    }

    missing_ids = set(service_ids) - set(master_services)

    if missing_ids:
        raise ValidationError(
            {
                "service_ids": (
                    "Мастер не оказывает одну или несколько выбранных услуг."
                )
            }
        )

    total_duration = 0
    total_price = Decimal("0.00")

    for service in services:
        master_service = master_services[service.id]

        duration = (
            master_service.duration_override
            or service.duration_min
        )
        price = (
            master_service.price_override
            if master_service.price_override is not None
            else service.price
        )

        total_duration += duration + service.buffer_min
        total_price += price

    return total_duration, total_price, master_services


def validate_master_schedule(master, start_at, end_at):
    local_start = (
        timezone.localtime(start_at)
        if timezone.is_aware(start_at)
        else start_at
    )
    local_end = (
        timezone.localtime(end_at)
        if timezone.is_aware(end_at)
        else end_at
    )

    if local_start.date() != local_end.date():
        raise ValidationError(
            "Запись не может переходить на следующий день."
        )
    absence_exists = MasterAbsence.objects.filter(
        master=master,
        start_date__lte=local_start.date(),
        end_date__gte=local_start.date(),
    ).exists()

    if absence_exists:
        raise ValidationError(
            "Мастер отсутствует в выбранную дату."
        )

    schedule = WorkSchedule.objects.filter(
        master=master,
        weekday=local_start.weekday(),
        is_day_off=False,
    ).first()

    if schedule is None:
        raise ValidationError(
            "У мастера нет рабочей смены в выбранный день."
        )

    if schedule.start_time is None or schedule.end_time is None:
        raise ValidationError(
            "Для рабочего дня не указано время смены."
        )

    shift_start = datetime.combine(local_start.date(), schedule.start_time)
    if (local_start.replace(tzinfo=None) - shift_start) % SLOT_STEP:
        raise ValidationError({"start_at": "Выберите время из списка свободных слотов."})

    if (
        local_start.time() < schedule.start_time
        or local_end.time() > schedule.end_time
    ):
        raise ValidationError(
            "Выбранное время находится за пределами рабочего графика."
        )


def has_booking_conflict(
    *,
    master_id,
    workplace_id,
    start_at,
    end_at,
    exclude_booking_id=None,
):
    queryset = Booking.objects.filter(
        status__in=ACTIVE_BOOKING_STATUSES,
        start_at__lt=end_at,
        end_at__gt=start_at,
    ).filter(
        Q(master_id=master_id) | Q(workplace_id=workplace_id)
    )

    if exclude_booking_id is not None:
        queryset = queryset.exclude(id=exclude_booking_id)

    return queryset.exists()


@transaction.atomic
def create_booking(
    *,
    client,
    master_id,
    workplace_id,
    services,
    start_at,
    comment="",
    actor=None,
):
    try:
        master = (
            Master.objects
            .select_for_update()
            .get(pk=master_id)
        )
    except Master.DoesNotExist:
        raise ValidationError({"master": "Мастер не найден."})

    try:
        workplace = (
            Workplace.objects
            .select_for_update()
            .get(pk=workplace_id)
        )
    except Workplace.DoesNotExist:
        raise ValidationError(
            {"workplace": "Рабочее место не найдено."}
        )

    if not master.is_active or not master.user.is_active:
        raise ValidationError(
            {"master": "Мастер сейчас недоступен."}
        )

    if not workplace.is_active:
        raise ValidationError(
            {"workplace": "Рабочее место сейчас недоступно."}
        )
    
    now = timezone.now()
    if start_at <= now:
        raise ValidationError({"start_at": "Нельзя создать запись в прошлом."})
    if timezone.localdate(start_at) > timezone.localdate(now) + timedelta(days=BOOKING_WINDOW_DAYS):
        raise ValidationError({"start_at": "Записаться можно не более чем на 90 дней вперёд."})
    
    total_duration, total_price, master_services = (
        calculate_services(master, services)
    )

    validate_workplace_for_services(
        workplace=workplace,
        services=services,
    )
    end_at = start_at + timedelta(minutes=total_duration)

    validate_master_schedule(
        master=master,
        start_at=start_at,
        end_at=end_at,
    )

    if has_booking_conflict(
        master_id=master.id,
        workplace_id=workplace.id,
        start_at=start_at,
        end_at=end_at,
    ):
        raise BookingConflictError()

    booking = Booking.objects.create(
        client=client,
        master=master,
        workplace=workplace,
        start_at=start_at,
        end_at=end_at,
        total_price=total_price,
        comment=comment,
        status=Booking.Status.NEW,
    )

    booking_services = []

    for service in services:
        master_service = master_services[service.id]

        price = (
            master_service.price_override
            if master_service.price_override is not None
            else service.price
        )
        duration = (
            master_service.duration_override
            or service.duration_min
        )

        booking_services.append(
            BookingService(
                booking=booking,
                service=service,
                price=price,
                duration_min=duration,
            )
        )

    BookingService.objects.bulk_create(booking_services)

    BookingHistory.objects.create(
        booking=booking,
        from_status="",
        to_status=Booking.Status.NEW,
        changed_by=actor or client,
        comment="Запись создана.",
    )

    return booking


def validate_reschedule(booking):
    if booking.status not in (Booking.Status.NEW, Booking.Status.CONFIRMED) or booking.start_at <= timezone.now():
        raise ValidationError({"detail": "Перенести можно только предстоящий визит."})


@transaction.atomic
def reschedule_booking(booking_id, *, client, start_at, workplace_id, expected_start_at):
    booking = Booking.objects.select_for_update().get(pk=booking_id, client=client)
    validate_reschedule(booking)
    if booking.start_at != expected_start_at:
        raise ValidationError({"detail": "Время визита уже изменилось. Обновите список записей."})

    master = Master.objects.select_for_update().get(pk=booking.master_id)
    workplace = Workplace.objects.select_for_update().filter(pk=workplace_id, is_active=True).first()
    if not master.is_active or not master.user.is_active or workplace is None:
        raise ValidationError({"detail": "Мастер или рабочее место недоступны."})

    now = timezone.now()
    if start_at <= now or start_at == booking.start_at or (
        timezone.localdate(start_at) > timezone.localdate(now) + timedelta(days=BOOKING_WINDOW_DAYS)
    ):
        raise ValidationError({"start_at": "Выберите новое время в пределах 90 дней."})
    services = [item.service for item in booking.booking_services.select_related("service")]
    calculate_services(master, services)
    validate_workplace_for_services(workplace, services)
    end_at = start_at + (booking.end_at - booking.start_at)
    validate_master_schedule(master, start_at, end_at)
    if has_booking_conflict(
        master_id=master.pk, workplace_id=workplace.pk, start_at=start_at,
        end_at=end_at, exclude_booking_id=booking.pk,
    ):
        raise BookingConflictError()

    old_start = timezone.localtime(booking.start_at)
    booking.start_at = start_at
    booking.end_at = end_at
    booking.workplace = workplace
    booking.save(update_fields=["start_at", "end_at", "workplace"])
    BookingHistory.objects.create(
        booking=booking, from_status=booking.status, to_status=booking.status, changed_by=client,
        comment=f"Визит перенесён с {old_start:%d.%m.%Y %H:%M} на {timezone.localtime(start_at):%d.%m.%Y %H:%M}.",
    )
    return booking
