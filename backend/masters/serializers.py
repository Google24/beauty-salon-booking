from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as ModelValidationError
from rest_framework import serializers

from catalog.models import Service

from .models import Master, MasterAbsence, MasterService, WorkSchedule

User = get_user_model()


def validate_model(model, instance, attrs, fields):
    values = {key: attrs.get(key, getattr(instance, key, None)) for key in fields}
    candidate = model(pk=getattr(instance, "pk", None), **values)
    try:
        candidate.clean()
    except ModelValidationError as error:
        raise serializers.ValidationError(getattr(error, "message_dict", error.messages)) from error


class MasterServiceSerializer(serializers.ModelSerializer):
    service_name = serializers.CharField(
        source="service.name",
        read_only=True,
    )
    master_name = serializers.CharField(
        source="master.display_name",
        read_only=True,
    )

    price = serializers.DecimalField(
        source="service.price", max_digits=10, decimal_places=2, read_only=True,
    )
    duration_min = serializers.IntegerField(source="service.duration_min", read_only=True)

    class Meta:
        model = MasterService
        fields = (
            "id",
            "master",
            "master_name",
            "service",
            "service_name",
            "price",
            "duration_min",
            "price_override",
            "duration_override",
        )
        read_only_fields = (
            "id",
            "master_name",
            "service_name",
        )


class MasterServiceShortSerializer(serializers.ModelSerializer):
    service_id  = serializers.IntegerField(source="service.id", read_only=True)
    service_name  = serializers.CharField(source="service.name", read_only=True)
    price = serializers.DecimalField(
        source="service.price",
        max_digits=10,
        decimal_places=2,
        read_only=True,
    )
    duration_min = serializers.IntegerField(
        source="service.duration_min",
        read_only=True,
    )

    class Meta:
        model = MasterService
        fields = (
            "service_id",
            "service_name",
            "price",
            "duration_min",
            "price_override",
            "duration_override",
        )


class MasterSerializer(serializers.ModelSerializer):
    services = MasterServiceShortSerializer(
        source="master_services",
        many=True,
        read_only=True,
    )
    user_email = serializers.EmailField(
        source="user.email",
        read_only=True,
    )

    class Meta:
        model = Master
        fields = (
            "id",
            "user",
            "user_email",
            "display_name",
            "specialization",
            "is_active",
            "info",
            "photo",
            "services",
        )
        read_only_fields = (
            "id",
            "services",
            "user_email",
        )

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        if not request or not request.user.is_authenticated or not (
            request.user.role == User.Role.ADMIN or request.user.is_superuser
        ):
            data.pop("user_email", None)
        return data

    def validate(self, attrs):
        if self.instance:
            validate_model(Master, self.instance, attrs, ("user", "is_active"))
        return attrs

    def validate_user(self, value):
        if value.role != User.Role.MASTER:
            raise serializers.ValidationError(
                "Пользователь должен иметь роль «мастер»."
            )

        return value


class WorkScheduleSerializer(serializers.ModelSerializer):
    weekday_name = serializers.CharField(
        source="get_weekday_display",
        read_only=True,
    )

    def to_internal_value(self, data):
        request = self.context.get("request")
        if request and request.user.role == User.Role.MASTER and not request.user.is_superuser:
            master = Master.objects.filter(user=request.user).first()
            if master is None:
                raise serializers.ValidationError({"master": "Сначала создайте профиль мастера."})
            data = data.copy()
            data["master"] = master.pk
        return super().to_internal_value(data)

    def validate(self, attrs):
        instance = self.instance
        master = attrs.get("master", getattr(instance, "master", None))
        if master is None:
            raise serializers.ValidationError({"master": "Выберите мастера."})
        start = attrs.get("start_time", getattr(instance, "start_time", None))
        end = attrs.get("end_time", getattr(instance, "end_time", None))
        day_off = attrs.get("is_day_off", getattr(instance, "is_day_off", False))
        if not day_off and start and end and end <= start:
            raise serializers.ValidationError({"end_time": "Конец смены должен быть позже начала."})
        validate_model(WorkSchedule, instance, attrs, ("master", "weekday", "start_time", "end_time", "is_day_off"))
        return attrs

    class Meta:
        model = WorkSchedule
        fields = (
            "id",
            "master",
            "weekday",
            "weekday_name",
            "start_time",
            "end_time",
            "is_day_off",
        )
        read_only_fields = (
            "id",
            "weekday_name",
        )
        extra_kwargs = {
            "master": {
                "required": False,
            },
        }


class MasterAbsenceSerializer(serializers.ModelSerializer):
    reason_name = serializers.CharField(
        source="get_reason_display",
        read_only=True,
    )

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError({"end_date": "Дата окончания должна быть не раньше начала."})
        validate_model(MasterAbsence, self.instance, attrs, ("master", "start_date", "end_date"))
        return attrs

    class Meta:
        model = MasterAbsence
        fields = (
            "id",
            "master",
            "start_date",
            "end_date",
            "reason",
            "reason_name",
            "comment",
        )
        read_only_fields = (
            "id",
            "reason_name",
        )