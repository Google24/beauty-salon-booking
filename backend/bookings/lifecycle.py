from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from catalog.models import Workplace
from masters.models import Master

from .exceptions import BookingConflictError
from .models import Booking, BookingHistory
from .services import (
    ACTIVE_BOOKING_STATUSES,
    has_booking_conflict,
    validate_master_schedule,
)


ALLOWED_STATUS_TRANSITIONS = {
    Booking.Status.NEW: {
        Booking.Status.CONFIRMED,
        Booking.Status.CANCELLED,
    },
    Booking.Status.CONFIRMED: {
        Booking.Status.IN_PROGRESS,
        Booking.Status.CANCELLED,
        Booking.Status.NO_SHOW,
    },
    Booking.Status.IN_PROGRESS: {
        Booking.Status.DONE,
    },
    Booking.Status.DONE: set(),
    Booking.Status.CANCELLED: set(),
    Booking.Status.NO_SHOW: set(),
}


def validate_status_transition(old_status, new_status):
    allowed_statuses = ALLOWED_STATUS_TRANSITIONS.get(
        old_status,
        set(),
    )

    if new_status not in allowed_statuses:
        raise ValidationError(
            {
                "status": (
                    f"Нельзя изменить статус "
                    f"с «{old_status}» на «{new_status}»."
                )
            }
        )

@transaction.atomic
def change_booking_status(booking_id, new_status, *, actor, comment="", override=False):
    booking = Booking.objects.select_for_update().get(pk=booking_id)
    old_status = booking.status
    if old_status == new_status:
        raise ValidationError({"status": "У записи уже установлен этот статус."})
    if not override:
        validate_status_transition(old_status, new_status)

    now = timezone.now()
    if new_status in (Booking.Status.IN_PROGRESS, Booking.Status.DONE, Booking.Status.NO_SHOW):
        if booking.start_at > now:
            raise ValidationError({"status": "Время визита ещё не наступило."})

    if old_status not in ACTIVE_BOOKING_STATUSES and new_status in ACTIVE_BOOKING_STATUSES:
        master = Master.objects.select_for_update().get(pk=booking.master_id)
        workplace = Workplace.objects.select_for_update().get(pk=booking.workplace_id)
        if not master.is_active or not master.user.is_active or not workplace.is_active:
            raise ValidationError({"status": "Мастер или рабочее место недоступны."})
        if booking.end_at <= now or (booking.start_at <= now and new_status != Booking.Status.IN_PROGRESS):
            raise ValidationError({"status": "Нельзя восстановить запись на прошедшее время."})
        validate_master_schedule(master, booking.start_at, booking.end_at)
        if has_booking_conflict(
            master_id=master.pk,
            workplace_id=workplace.pk,
            start_at=booking.start_at,
            end_at=booking.end_at,
            exclude_booking_id=booking.pk,
        ):
            raise BookingConflictError()

    booking.status = new_status
    booking.save(update_fields=("status",))
    BookingHistory.objects.create(
        booking=booking,
        from_status=old_status,
        to_status=new_status,
        changed_by=actor,
        comment=comment,
    )
    return booking
