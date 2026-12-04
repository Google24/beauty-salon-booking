from datetime import date

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .availability import get_available_slots
from .serializers import AvailableSlotSerializer


class AvailableSlotsView(APIView):
    permission_classes = (permissions.AllowAny,)

    @extend_schema(
        parameters=[
            OpenApiParameter(
                name="master",
                type=int,
                required=True,
                description="ID мастера",
            ),
            OpenApiParameter(
                name="service",
                type={"type": "array", "items": {"type": "integer"}},
                required=True,
                description="ID услуги. Можно передать несколько раз.",
            ),
            OpenApiParameter(
                name="date",
                type=str,
                required=True,
                description="Дата в формате YYYY-MM-DD",
            ),
        ],
        responses=AvailableSlotSerializer(many=True),
    )

    def get(self, request):
        master_id = request.query_params.get("master")
        service_values = request.query_params.getlist("service")
        date_value = request.query_params.get("date")

        if not master_id:
            return Response(
                {"master": "Укажите id мастера."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not service_values:
            return Response(
                {"service": "Укажите хотя бы одну услугу."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not date_value:
            return Response(
                {"date": "Укажите дату в формате YYYY-MM-DD."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            master_id = int(master_id)
            service_ids = [int(value) for value in service_values]
            selected_date = date.fromisoformat(date_value)
            if not all(0 < value <= 2**63 - 1 for value in (master_id, *service_ids)):
                raise ValueError
        except ValueError:
            return Response(
                {"detail": "Неверный формат параметров."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        slots = get_available_slots(
            master_id=master_id,
            service_ids=service_ids,
            selected_date=selected_date,
        )

        return Response(AvailableSlotSerializer(slots, many=True).data)
