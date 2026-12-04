from datetime import timedelta

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, permissions, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from catalog.models import Service
from masters.models import Master

from .availability import get_available_slots
from .models import WaitlistEntry
from .serializers import AvailableSlotSerializer, BookingSerializer
from .services import BOOKING_WINDOW_DAYS, calculate_services, create_booking


class IsWaitlistClient(permissions.BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return user.is_authenticated and user.role == "client" and not user.is_superuser


class WaitlistSerializer(serializers.ModelSerializer):
    master = serializers.PrimaryKeyRelatedField(
        queryset=Master.objects.filter(is_active=True, user__is_active=True),
    )
    service = serializers.PrimaryKeyRelatedField(queryset=Service.objects.filter(is_active=True))
    master_name = serializers.CharField(source="master.display_name", read_only=True)
    service_name = serializers.CharField(source="service.name", read_only=True)

    class Meta:
        model = WaitlistEntry
        fields = ("id", "master", "service", "master_name", "service_name", "date")

    def validate(self, attrs):
        today = timezone.localdate()
        if not today <= attrs["date"] <= today + timedelta(days=BOOKING_WINDOW_DAYS):
            raise ValidationError({"date": "Выберите дату в пределах ближайших 90 дней."})
        calculate_services(attrs["master"], [attrs["service"]])
        return attrs


class WaitlistConfirmationSerializer(serializers.Serializer):
    start_at = serializers.DateTimeField()
    workplace = serializers.IntegerField(min_value=1, max_value=2**63 - 1)


def slots_for(entry):
    return get_available_slots(
        master_id=entry.master_id, service_ids=[entry.service_id], selected_date=entry.date,
    )


class WaitlistViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = WaitlistSerializer
    permission_classes = (IsWaitlistClient,)
    lookup_value_regex = r"[0-9]+"

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return WaitlistEntry.objects.none()
        return WaitlistEntry.objects.filter(
            client=self.request.user, fulfilled_at__isnull=True, date__gte=timezone.localdate(),
        ).select_related("master", "service").order_by("date", "pk")

    def create(self, request):
        payload = self.get_serializer(data=request.data)
        payload.is_valid(raise_exception=True)
        values = payload.validated_data
        entry = WaitlistEntry(**values)
        if slots_for(entry):
            raise ValidationError({"detail": "На эту дату уже есть свободное время. Обновите список слотов."})
        entry, created = WaitlistEntry.objects.get_or_create(
            client=request.user, fulfilled_at=None, **values,
        )
        return Response(self.get_serializer(entry).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @action(detail=True, methods=("get",))
    def slots(self, request, pk=None):
        entry = self.get_object()
        return Response(AvailableSlotSerializer(slots_for(entry), many=True).data)

    @action(detail=True, methods=("post",))
    @transaction.atomic
    def confirm(self, request, pk=None):
        entry = get_object_or_404(self.get_queryset().select_for_update(of=("self",)), pk=pk)
        payload = WaitlistConfirmationSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        start_at = payload.validated_data["start_at"]
        if timezone.localdate(start_at) != entry.date:
            raise ValidationError({"start_at": "Выберите время на дату из заявки."})
        booking = create_booking(
            client=request.user, master_id=entry.master_id,
            workplace_id=payload.validated_data["workplace"],
            services=[entry.service], start_at=start_at,
        )
        entry.fulfilled_at = timezone.now()
        entry.save(update_fields=["fulfilled_at"])
        return Response(BookingSerializer(booking).data, status=status.HTTP_201_CREATED)

    @transaction.atomic
    def destroy(self, request, pk=None):
        entry = get_object_or_404(self.get_queryset().select_for_update(of=("self",)), pk=pk)
        entry.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
