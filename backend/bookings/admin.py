from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied
from django.template.response import TemplateResponse
from rest_framework.exceptions import APIException

from .admin_forms import AdminBookingForm
from .lifecycle import change_booking_status

from .models import Booking, BookingHistory, BookingService, Review


class ReadOnlyAdmin:
    def has_add_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class BookingServiceInline(ReadOnlyAdmin, admin.TabularInline):
    model = BookingService
    extra = 0


def status_action(new_status, label):
    @admin.action(description=label, permissions=["change"])
    def apply(modeladmin, request, queryset):
        for booking_id in queryset.values_list("pk", flat=True):
            try:
                change_booking_status(booking_id, new_status, actor=request.user)
            except APIException as error:
                details = error.detail
                message = next(iter(details.values())) if isinstance(details, dict) else details
                if isinstance(message, list):
                    message = message[0]
                modeladmin.message_user(request, f"Запись №{booking_id}. {message}", messages.ERROR)
            except Booking.DoesNotExist:
                modeladmin.message_user(request, f"Запись №{booking_id} уже удалена.", messages.ERROR)
            else:
                modeladmin.message_user(request, f"Статус записи №{booking_id} изменён.", messages.SUCCESS)

    apply.__name__ = f"mark_{new_status}"
    return apply


class BookingHistoryInline(ReadOnlyAdmin, admin.TabularInline):
    model = BookingHistory
    extra = 0
    readonly_fields = (
        "from_status",
        "to_status",
        "changed_by",
        "changed_at",
        "comment",
    )
    can_delete = False

@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ("booking", "rating", "created_at")
    list_filter = ("rating", "created_at")
    search_fields = (
        "booking__client__email",
        "booking__master__display_name",
        "text",
    )
    readonly_fields = ("booking", "created_at")

    def has_add_permission(self, request):
        return False


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "client",
        "master",
        "workplace",
        "start_at",
        "end_at",
        "status",
        "total_price",
    )
    list_filter = (
        "status",
        "master",
        "workplace",
        "start_at",
    )
    search_fields = (
        "client__email",
        "client__first_name",
        "client__last_name",
        "master__display_name",
    )
    readonly_fields = (
        "client", "master", "workplace", "start_at", "end_at",
        "status", "comment", "created_at", "total_price",
    )
    inlines = (BookingServiceInline, BookingHistoryInline)
    actions = (
        status_action(Booking.Status.CONFIRMED, "Подтвердить записи"),
        status_action(Booking.Status.IN_PROGRESS, "Начать визиты"),
        status_action(Booking.Status.DONE, "Завершить визиты"),
        status_action(Booking.Status.CANCELLED, "Отменить записи"),
        status_action(Booking.Status.NO_SHOW, "Отметить неявку"),
    )

    def add_view(self, request, form_url="", extra_context=None):
        if not self.has_add_permission(request):
            raise PermissionDenied
        form = AdminBookingForm(request.POST if request.method == "POST" else None)
        if request.method == "POST" and form.is_valid():
            try:
                booking = form.save(request.user)
            except APIException as error:
                details = error.detail
                if isinstance(details, dict):
                    for key, value in details.items():
                        form.add_error(key if key in form.fields else None, value)
                else:
                    form.add_error(None, details)
            else:
                self.log_addition(request, booking, "Создана запись.")
                return self.response_add(request, booking)
        request.current_app = self.admin_site.name
        context = {
            **self.admin_site.each_context(request),
            "title": "Добавить запись",
            "opts": self.model._meta,
            "form": form,
            **(extra_context or {}),
        }
        return TemplateResponse(request, "admin/bookings/booking/add_booking.html", context)


@admin.register(BookingService)
class BookingServiceAdmin(ReadOnlyAdmin, admin.ModelAdmin):
    list_display = (
        "booking",
        "service",
        "price",
        "duration_min",
    )
    list_filter = ("service",)
    search_fields = (
        "booking__client__email",
        "service__name",
    )


@admin.register(BookingHistory)
class BookingHistoryAdmin(ReadOnlyAdmin, admin.ModelAdmin):
    list_display = (
        "booking",
        "from_status",
        "to_status",
        "changed_by",
        "changed_at",
    )
    list_filter = ("from_status", "to_status", "changed_at")
    search_fields = (
        "booking__client__email",
        "changed_by__email",
        "comment",
    )
    readonly_fields = (
        "booking",
        "from_status",
        "to_status",
        "changed_by",
        "changed_at",
        "comment",
    )

# Register your models here.
