from rest_framework import permissions, viewsets
from rest_framework.filters import OrderingFilter, SearchFilter

from accounts.permissions import IsAdmin
from config.api_filters import integer_param

from .models import Booking, Review
from .serializers import AdminReviewSerializer, PublicReviewSerializer


class PublicReviewViewSet(viewsets.ReadOnlyModelViewSet):
    """Публичные отзывы для сайта: без email и персональных данных клиента."""

    serializer_class = PublicReviewSerializer
    permission_classes = (permissions.AllowAny,)
    filter_backends = (OrderingFilter,)
    ordering_fields = ("created_at", "rating", "id")
    ordering = ("-created_at",)

    def get_queryset(self):
        queryset = Review.objects.select_related(
            "booking__client",
            "booking__master",
        ).filter(booking__status=Booking.Status.DONE)

        master_id = integer_param(self.request.query_params, "master")

        if master_id:
            queryset = queryset.filter(booking__master_id=master_id)

        rating = integer_param(self.request.query_params, "rating", maximum=5)

        if rating:
            queryset = queryset.filter(rating=rating)

        return queryset


class ReviewViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AdminReviewSerializer
    permission_classes = (IsAdmin,)
    filter_backends = (SearchFilter, OrderingFilter)
    search_fields = (
        "booking__client__email",
        "booking__client__first_name",
        "booking__client__last_name",
        "booking__master__display_name",
        "text",
    )
    ordering_fields = ("created_at", "rating", "id")
    ordering = ("-created_at",)

    def get_queryset(self):
        queryset = Review.objects.select_related(
            "booking__client",
            "booking__master",
        )

        rating = integer_param(self.request.query_params, "rating", maximum=5)

        if rating:
            queryset = queryset.filter(rating=rating)

        return queryset
