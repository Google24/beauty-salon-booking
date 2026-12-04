from django.urls import path
from rest_framework.routers import DefaultRouter
from .review_views import PublicReviewViewSet, ReviewViewSet
from .slot_views import AvailableSlotsView
from .views import BookingViewSet

router = DefaultRouter()
router.register("bookings", BookingViewSet, basename="booking")
router.register("reviews", ReviewViewSet, basename="review")
router.register("public-reviews", PublicReviewViewSet, basename="public-review")

urlpatterns = [
    path("slots/", AvailableSlotsView.as_view(), name="available-slots"),
]

urlpatterns += router.urls