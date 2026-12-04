from datetime import timedelta

from django.utils import timezone
from rest_framework.exceptions import ValidationError

from catalog.models import Service, Workplace
from masters.models import Master, MasterAbsence, WorkSchedule

from .models import Booking
from .services import (
    ACTIVE_BOOKING_STATUSES,
    BOOKING_WINDOW_DAYS,
    SLOT_STEP,
    calculate_services,
    make_datetime,
)


def get_available_slots(*, master_id, service_ids, selected_date, booking=None):
    now = timezone.now()
    today = timezone.localdate(now)
    if not today <= selected_date <= today + timedelta(days=BOOKING_WINDOW_DAYS):
        return []
    try:
        master = Master.objects.get(pk=master_id)
    except Master.DoesNotExist:
        raise ValidationError({"master": "Мастер не найден."})

    if not master.is_active or not master.user.is_active:
        return []

    services = list(
        Service.objects.filter(
            id__in=service_ids,
            is_active=True,
        )
    )

    if len(services) != len(service_ids):
        raise ValidationError(
            {"service_ids": "Одна или несколько услуг не найдены."}
        )

    total_duration, _, _ = calculate_services(master, services)
    duration = (
        booking.end_at - booking.start_at if booking else timedelta(minutes=total_duration)
    )

    absence_exists = MasterAbsence.objects.filter(
        master=master,
        start_date__lte=selected_date,
        end_date__gte=selected_date,
    ).exists()

    if absence_exists:
        return []

    schedule = WorkSchedule.objects.filter(
        master=master,
        weekday=selected_date.weekday(),
        is_day_off=False,
    ).first()

    if schedule is None:
        return []

    active_workplaces = list(
        Workplace.objects.filter(is_active=True)
    )

    compatible_workplaces = [
        workplace
        for workplace in active_workplaces
        if all(
            service.required_workplace_type == "any"
            or service.required_workplace_type
            == workplace.workplace_type
            for service in services
        )
    ]

    if not compatible_workplaces:
        return []

    shift_start = make_datetime(
        selected_date,
        schedule.start_time,
    )
    shift_end = make_datetime(
        selected_date,
        schedule.end_time,
    )

    existing_bookings = Booking.objects.filter(
        status__in=ACTIVE_BOOKING_STATUSES,
        start_at__lt=shift_end,
        end_at__gt=shift_start,
    )
    if booking:
        existing_bookings = existing_bookings.exclude(pk=booking.pk)
    existing_bookings = list(existing_bookings)

    slots = []
    current = shift_start

    while current + duration <= shift_end:
        slot_end = current + duration

        master_busy = any(
            booking.master_id == master.id
            and booking.start_at < slot_end
            and booking.end_at > current
            for booking in existing_bookings
        )

        if current > now and not master_busy and (not booking or current != booking.start_at):
            free_workplace = next(
                (
                    workplace
                    for workplace in compatible_workplaces
                    if not any(
                        booking.workplace_id == workplace.id
                        and booking.start_at < slot_end
                        and booking.end_at > current
                        for booking in existing_bookings
                    )
                ),
                None,
            )

            if free_workplace is not None:
                slots.append(
                    {
                        "start_at": current,
                        "end_at": slot_end,
                        "workplace_id": free_workplace.id,
                        "workplace_name": free_workplace.name,
                    }
                )

        current += SLOT_STEP

    return slots
