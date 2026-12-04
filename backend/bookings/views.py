from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.response import Response
from config.api_filters import date_param, integer_param
from accounts.permissions import IsAdmin, IsMaster
from .models import Booking, Review
from .serializers import (
    BookingHistorySerializer,
    BookingSerializer,
    BookingStatusSerializer,
    ReviewSerializer,
)
from .lifecycle import change_booking_status
from .availability import get_available_slots
from .serializers import AvailableSlotSerializer
from .services import reschedule_booking, validate_reschedule


class RescheduleSerializer(serializers.Serializer):
    start_at = serializers.DateTimeField()
    expected_start_at = serializers.DateTimeField()
    workplace = serializers.IntegerField(min_value=1, max_value=2**63 - 1)


class BookingViewSet(viewsets.ModelViewSet):
    queryset = Booking.objects.all()
    lookup_value_regex = r"[0-9]+"
    serializer_class = BookingSerializer
    permission_classes = (permissions.IsAuthenticated,)
    filter_backends = (SearchFilter, OrderingFilter)
    search_fields = (
        "client__email",
        "client__first_name",
        "client__last_name",
        "master__display_name",
        "workplace__name",
    )
    ordering_fields = (
        "id",
        "start_at",
        "end_at",
        "status",
        "total_price",
        "created_at",
    )
    ordering = ("-start_at",)

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.queryset.none()
        queryset = (
            Booking.objects
            .select_related(
                "client",
                "master",
                "workplace",
            )
            .prefetch_related(
                "booking_services__service",
                "history__changed_by",
            )
        )

        user = self.request.user

        if user.is_superuser or user.role == "admin":
            pass
        elif user.role == "master":
            queryset = queryset.filter(master__user=user)
        else:
            queryset = queryset.filter(client=user)

        query = self.request.query_params
        status_value = query.get("status")

        if status_value:
            queryset = queryset.filter(status=status_value)

        master_id = integer_param(query, "master")

        if master_id:
            queryset = queryset.filter(master_id=master_id)

        workplace_id = integer_param(query, "workplace")

        if workplace_id:
            queryset = queryset.filter(workplace_id=workplace_id)

        client_id = integer_param(query, "client")

        if client_id:
            queryset = queryset.filter(client_id=client_id)

        date_from = date_param(query, "date_from")

        if date_from:
            queryset = queryset.filter(start_at__date__gte=date_from)

        date_to = date_param(query, "date_to")

        if date_from and date_to and date_to < date_from:
            raise ValidationError({"date_to": "Дата окончания должна быть не раньше начала."})
        if date_to:
            queryset = queryset.filter(start_at__date__lte=date_to)

        exact_date = date_param(query, "date")

        if exact_date:
            queryset = queryset.filter(start_at__date=exact_date)

        return queryset

    def get_permissions(self):
        if self.action in ("destroy", "admin_status"):
            return [IsAdmin()]
        if self.action == "set_status":
            return [(IsAdmin | IsMaster)()]
        return super().get_permissions()

    def update(self, request, *args, **kwargs):
        return Response(
            {
                "detail": (
                    "Изменение записи через этот endpoint запрещено. "
                    "Используйте отмену или смену статуса."
                )
            },
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def partial_update(self, request, *args, **kwargs):
        return Response(
            {
                "detail": (
                    "Изменение записи через этот endpoint запрещено. "
                    "Используйте отмену или смену статуса."
                )
            },
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )
        
    def perform_create(self, serializer):
        if self.request.user.role != "client":
            raise PermissionDenied(
                "Создавать записи может только клиент."
        )

        serializer.save()

    @action(detail=True, methods=("get", "post"), url_path="reschedule")
    def reschedule(self, request, pk=None):
        if request.user.role != "client" or request.user.is_superuser:
            raise PermissionDenied("Перенос доступен только клиенту.")
        booking = self.get_object()
        if request.method == "GET":
            validate_reschedule(booking)
            selected_date = date_param(request.query_params, "date")
            if selected_date is None:
                raise ValidationError({"date": "Укажите дату визита."})
            slots = get_available_slots(
                master_id=booking.master_id,
                service_ids=[item.service_id for item in booking.booking_services.all()],
                selected_date=selected_date,
                booking=booking,
            )
            return Response(AvailableSlotSerializer(slots, many=True).data)

        payload = RescheduleSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        booking = reschedule_booking(
            booking.pk, client=request.user,
            start_at=payload.validated_data["start_at"],
            expected_start_at=payload.validated_data["expected_start_at"],
            workplace_id=payload.validated_data["workplace"],
        )
        return Response(BookingSerializer(booking).data)

    @action(detail=True, methods=("post",), url_path="cancel")
    def cancel(self, request, pk=None):
        with transaction.atomic():
            booking = get_object_or_404(
                Booking.objects.select_for_update(), pk=self.get_object().pk,
            )
            if not IsAdmin().has_permission(request, self):
                if request.user.role != "client" or booking.client_id != request.user.pk:
                    raise PermissionDenied("Можно отменить только свою запись.")
                if booking.start_at <= timezone.now():
                    raise ValidationError({"status": "Время визита уже наступило."})

            booking = change_booking_status(
                booking.pk, Booking.Status.CANCELLED, actor=request.user,
                comment="Запись отменена.",
            )
        return Response(BookingSerializer(booking).data)

    @action(detail=True, methods=("patch",), url_path="status")
    def set_status(self, request, pk=None):
        booking = self.get_object()
        serializer = BookingStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking = change_booking_status(
            booking.pk, actor=request.user, new_status=serializer.validated_data["status"],
            comment=serializer.validated_data["comment"],
        )
        return Response(BookingSerializer(booking).data)

    @action(
        detail=True,
        methods=("get",),
        url_path="history",
    )
    def history(self, request, pk=None):
        booking = self.get_object()

        history = booking.history.all()
        serializer = BookingHistorySerializer(
            history,
            many=True,
        )

        return Response(serializer.data)
    
    @action(
        detail=True,
        methods=("post",),
        url_path="review",
    )
    @transaction.atomic
    def review(self, request, pk=None):
        booking = get_object_or_404(Booking.objects.select_for_update(), pk=self.get_object().pk)
        if booking.client_id != request.user.id:
            raise PermissionDenied(
                "Оставить отзыв можно только на свою запись."
            )
        if booking.status != Booking.Status.DONE:
            return Response(
                {"detail": "Отзыв можно оставить после завершения записи."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if hasattr(booking, "review"):
            return Response(
                {"detail": "Для этой записи отзыв уже оставлен."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = ReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        review = serializer.save(booking=booking)
        return Response(
            ReviewSerializer(review).data,
            status=status.HTTP_201_CREATED,
        )
    @action(detail=True, methods=("patch",), url_path="admin-status")
    def admin_status(self, request, pk=None):
        booking = self.get_object()
        serializer = BookingStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking = change_booking_status(
            booking.pk, actor=request.user, override=True,
            new_status=serializer.validated_data["status"],
            comment=serializer.validated_data["comment"] or "Статус изменён администратором.",
        )
        return Response(BookingSerializer(booking).data)
