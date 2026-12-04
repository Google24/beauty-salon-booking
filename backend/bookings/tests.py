from datetime import datetime, time, timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from catalog.models import Service, ServiceCategory, Workplace
from masters.models import Master, MasterService, WorkSchedule

from .models import Booking

User = get_user_model()


class SalonJourneysTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.client_user = User.objects.create_user(email="client@example.test")
        cls.other_client = User.objects.create_user(email="other@example.test")
        cls.master_user = User.objects.create_user(email="master@example.test", role=User.Role.MASTER)
        cls.other_master_user = User.objects.create_user(email="other-master@example.test", role=User.Role.MASTER)
        cls.admin = User.objects.create_superuser("admin@example.test", "Test-admin-45!")
        cls.master = Master.objects.create(
            user=cls.master_user, display_name="Мастер", specialization=Master.Specialization.MANICURE,
        )
        cls.other_master = Master.objects.create(
            user=cls.other_master_user, display_name="Другой мастер", specialization=Master.Specialization.MANICURE,
        )
        cls.workplace = Workplace.objects.create(name="Стол 1")
        cls.other_workplace = Workplace.objects.create(name="Стол 2")
        cls.category = ServiceCategory.objects.create(name="Маникюр")
        cls.service = Service.objects.create(
            name="Покрытие", category=cls.category, price=1000, duration_min=60,
            buffer_min=10, required_workplace_type=Service.WorkplaceRequirement.MANICURE_TABLE,
        )
        cls.now = timezone.make_aware(datetime(2026, 12, 4, 10, 4))
        for master in (cls.master, cls.other_master):
            MasterService.objects.create(
                master=master, service=cls.service, price_override=1500, duration_override=45,
            )
            WorkSchedule.objects.create(
                master=master, weekday=cls.now.weekday(), start_time=time(10), end_time=time(20),
            )

    def setUp(self):
        clock = patch("django.utils.timezone.now", return_value=self.now)
        self.clock = clock.start()
        self.addCleanup(clock.stop)

    def visit_time(self, hour=11, minute=0):
        return self.now.replace(hour=hour, minute=minute)

    def find_slots(self, day=None):
        return self.client.get("/api/bookings/slots/", {
            "master": self.master.pk, "service": self.service.pk,
            "date": (day or self.now.date()).isoformat(),
        })

    def book(self, start=None, master=None, workplace=None):
        return self.client.post("/api/bookings/bookings/", {
            "master": (master or self.master).pk,
            "workplace": (workplace or self.workplace).pk,
            "service_ids": [self.service.pk],
            "start_at": (start or self.visit_time()).isoformat(),
        }, format="json")

    def booking_url(self, booking_id, action=""):
        return f"/api/bookings/bookings/{booking_id}/{action}"

    def change_status(self, booking_id, new_status, action="status"):
        return self.client.patch(self.booking_url(booking_id, f"{action}/"), {
            "status": new_status,
        }, format="json")

    def test_admin_can_assign_available_master_account_only_once(self):
        self.client.force_authenticate(self.admin)
        users_url = "/api/auth/users/"
        options = {"available_for_master": "1"}
        self.assertEqual(self.client.get(users_url, options).data, [])
        self.client.patch(f"{users_url}{self.other_client.pk}/", {"role": "master"})
        available = self.client.get(users_url, options).data
        self.assertEqual([user["id"] for user in available], [self.other_client.pk])
        profile = {"user": self.other_client.pk, "display_name": "Новый мастер",
                   "specialization": Master.Specialization.MANICURE}
        self.assertEqual(self.client.post("/api/masters/", profile).status_code, 201)
        self.assertEqual(self.client.get(users_url, options).data, [])
        self.assertEqual(self.client.post("/api/masters/", profile).status_code, 400)

    def test_guest_slots_show_only_future_and_compatible_resources(self):
        response = self.find_slots()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data[0]["start_at"], self.visit_time(10, 15).isoformat())
        self.assertEqual(response.data[0]["end_at"], self.visit_time(11, 10).isoformat())
        self.assertEqual(self.find_slots(self.now.date() - timedelta(days=1)).data, [])
        self.assertEqual(self.find_slots(self.now.date() + timedelta(days=91)).data, [])
        public_master = self.client.get(f"/api/masters/{self.master.pk}/")
        self.assertNotIn("user_email", public_master.data)
        self.assertEqual(self.book().status_code, 401)

    def test_client_books_then_cancels_and_slot_returns(self):
        self.client.force_authenticate(self.client_user)
        response = self.book()
        self.assertEqual(response.status_code, 201, response.data)
        booking_id = response.data["id"]
        self.assertEqual(response.data["total_price"], "1500.00")
        self.assertEqual(response.data["end_at"], self.visit_time(11, 55).isoformat())
        self.assertFalse(any(slot["start_at"] == self.visit_time().isoformat() for slot in self.find_slots().data))
        self.assertEqual(self.book().status_code, 409)
        self.assertEqual(self.book(master=self.other_master).status_code, 409)
        self.assertEqual(self.book(workplace=self.other_workplace).status_code, 409)
        self.assertEqual(self.book(self.visit_time(12)).status_code, 201)
        self.assertEqual(self.client.post(self.booking_url(booking_id, "cancel/")).status_code, 200)
        self.assertTrue(any(slot["start_at"] == self.visit_time().isoformat() for slot in self.find_slots().data))
        self.assertEqual(self.client.post(self.booking_url(booking_id, "cancel/")).status_code, 400)

    def test_waitlist_after_reschedule_handles_a_taken_slot_and_allows_retry(self):
        schedule = self.master.work_schedules.get()
        schedule.end_time = time(11, 10)
        schedule.save(update_fields=["end_time"])
        tomorrow = self.now.date() + timedelta(days=1)
        WorkSchedule.objects.create(
            master=self.master, weekday=tomorrow.weekday(), start_time=time(10), end_time=time(12),
        )
        original_time = self.visit_time(10, 15)
        self.client.force_authenticate(self.client_user)
        original_id = self.book(original_time).data["id"]
        list_url = "/api/bookings/waitlist/"
        request = {"master": self.master.pk, "service": self.service.pk, "date": self.now.date()}
        self.client.force_authenticate(self.other_client)
        response = self.client.post(list_url, request)
        self.assertEqual(response.status_code, 201, response.data)
        entry_id = response.data["id"]
        self.assertEqual(self.client.post(list_url, request).data["id"], entry_id)
        slots_url = f"{list_url}{entry_id}/slots/"
        confirm_url = f"{list_url}{entry_id}/confirm/"
        self.assertEqual(self.client.get(slots_url).data, [])

        self.client.force_authenticate(self.client_user)
        self.assertEqual(self.client.get(slots_url).status_code, 404)
        self.assertEqual(self.client.get(list_url).data, [])
        move = self.client.post(self.booking_url(original_id, "reschedule/"), {
            "expected_start_at": original_time.isoformat(),
            "start_at": (original_time + timedelta(days=1)).isoformat(),
            "workplace": self.workplace.pk,
        }, format="json")
        self.assertEqual(move.status_code, 200, move.data)

        self.client.force_authenticate(self.other_client)
        slot = self.client.get(slots_url).data[0]
        self.assertEqual(slot["start_at"], original_time.isoformat())
        payload = {"start_at": slot["start_at"], "workplace": slot["workplace_id"]}

        self.client.force_authenticate(self.client_user)
        competing = self.book(original_time)
        self.assertEqual(competing.status_code, 201, competing.data)
        self.client.force_authenticate(self.other_client)
        self.assertEqual(self.client.post(confirm_url, payload).status_code, 409)
        self.assertEqual(self.client.get(list_url).data[0]["id"], entry_id)

        self.client.force_authenticate(self.client_user)
        self.assertEqual(self.client.post(self.booking_url(competing.data["id"], "cancel/")).status_code, 200)
        self.client.force_authenticate(self.other_client)
        confirmation = self.client.post(confirm_url, payload)
        self.assertEqual(confirmation.status_code, 201, confirmation.data)
        self.assertEqual(Booking.objects.get(pk=confirmation.data["id"]).client, self.other_client)
        self.assertEqual(self.client.get(list_url).data, [])
        self.assertEqual(self.client.post(confirm_url, payload).status_code, 404)

    def test_booking_rejects_bad_time_and_workplace(self):
        self.client.force_authenticate(self.client_user)
        self.assertEqual(self.book(self.visit_time(10)).status_code, 400)
        self.assertEqual(self.book(self.visit_time(11, 7)).status_code, 400)
        self.assertEqual(self.book(self.visit_time() + timedelta(days=91)).status_code, 400)
        chair = Workplace.objects.create(name="Кресло", workplace_type=Workplace.WorkplaceType.PEDICURE_CHAIR)
        self.assertEqual(self.book(workplace=chair).status_code, 400)

    def test_client_reschedules_and_conflict_preserves_original_time(self):
        self.client.force_authenticate(self.client_user)
        booking_id = self.book().data["id"]
        url = self.booking_url(booking_id, "reschedule/")
        self.client.force_authenticate(self.other_client)
        self.assertEqual(self.book(self.visit_time(13)).status_code, 201)
        self.assertEqual(self.client.get(url, {"date": self.now.date()}).status_code, 404)

        self.client.force_authenticate(self.client_user)
        slots = self.client.get(url, {"date": self.now.date()})
        self.assertEqual(slots.status_code, 200, slots.data)
        self.assertIn(self.visit_time(11, 15).isoformat(), [slot["start_at"] for slot in slots.data])
        payload = {
            "expected_start_at": self.visit_time().isoformat(),
            "start_at": self.visit_time(13).isoformat(),
            "workplace": self.workplace.pk,
        }
        self.assertEqual(self.client.post(url, payload, format="json").status_code, 409)
        self.assertEqual(Booking.objects.get(pk=booking_id).start_at, self.visit_time())
        payload["start_at"] = self.visit_time(12).isoformat()
        response = self.client.post(url, payload, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["id"], booking_id)
        self.assertEqual(response.data["end_at"], self.visit_time(12, 55).isoformat())
        self.assertEqual(response.data["total_price"], "1500.00")
        self.assertIn(self.visit_time().isoformat(), [slot["start_at"] for slot in self.find_slots().data])
        self.assertEqual(self.client.post(url, payload, format="json").status_code, 400)

        for user in (self.master_user, self.admin):
            self.client.force_authenticate(user)
            self.assertEqual(self.client.get(self.booking_url(booking_id)).data["start_at"], payload["start_at"])

    def test_role_boundaries_and_full_visit_with_review(self):
        self.client.force_authenticate(self.client_user)
        booking_id = self.book().data["id"]
        self.assertEqual(self.change_status(booking_id, "confirmed").status_code, 403)
        self.assertEqual(self.client.post(self.booking_url(booking_id, "review/"), {"rating": 5}).status_code, 400)

        self.client.force_authenticate(self.other_client)
        self.assertEqual(self.client.get(self.booking_url(booking_id)).status_code, 404)
        self.assertEqual(self.client.post(self.booking_url(booking_id, "cancel/")).status_code, 404)

        self.client.force_authenticate(self.other_master_user)
        self.assertEqual(self.change_status(booking_id, "confirmed").status_code, 404)
        self.assertEqual(self.client.get("/api/bookings/bookings/").data, [])

        self.client.force_authenticate(self.master_user)
        self.assertEqual(self.client.get(self.booking_url(booking_id)).status_code, 200)
        self.assertEqual(self.book().status_code, 403)
        self.assertEqual(self.change_status(booking_id, "done").status_code, 400)
        self.assertEqual(self.change_status(booking_id, "confirmed").status_code, 200)
        self.assertEqual(self.change_status(booking_id, "in_progress").status_code, 400)

        self.clock.return_value = self.visit_time()
        self.assertEqual(self.change_status(booking_id, "in_progress").status_code, 200)
        self.assertEqual(self.change_status(booking_id, "done").status_code, 200)
        self.assertEqual(Booking.objects.get(pk=booking_id).history.count(), 4)

        self.client.force_authenticate(self.client_user)
        self.assertEqual(self.client.post(self.booking_url(booking_id, "review/"), {"rating": 6}).status_code, 400)
        self.assertEqual(self.client.post(self.booking_url(booking_id, "review/"), {"rating": 5}).status_code, 201)
        self.assertEqual(self.client.post(self.booking_url(booking_id, "review/"), {"rating": 5}).status_code, 400)
        self.client.force_authenticate(None)
        public_review = self.client.get("/api/bookings/public-reviews/").data[0]
        self.assertEqual(public_review["rating"], 5)
        self.assertNotIn("client_email", public_review)

    def test_admin_cannot_reopen_conflicting_booking(self):
        self.client.force_authenticate(self.client_user)
        booking_id = self.book().data["id"]
        self.client.post(self.booking_url(booking_id, "cancel/"))
        self.assertEqual(self.book().status_code, 201)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.change_status(booking_id, "confirmed", "admin-status").status_code, 409)
        self.assertEqual(Booking.objects.get(pk=booking_id).status, Booking.Status.CANCELLED)

    def test_admin_archives_master_with_history_and_preserves_booking(self):
        self.client.force_authenticate(self.client_user)
        booking_id = self.book().data["id"]
        self.client.force_authenticate(self.admin)
        master_url = f"/api/masters/{self.master.pk}/"
        self.assertEqual(self.client.delete(master_url).status_code, 409)
        self.assertEqual(self.change_status(booking_id, "cancelled").status_code, 200)
        self.assertEqual(self.client.delete(master_url).status_code, 200)
        self.assertTrue(Booking.objects.filter(pk=booking_id).exists())
        self.assertEqual(self.client.delete(f"/api/masters/{self.other_master.pk}/").status_code, 204)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(master_url).status_code, 404)

    def test_admin_cannot_place_absence_or_shorten_shift_over_booked_visit(self):
        self.client.force_authenticate(self.client_user)
        self.assertEqual(self.book().status_code, 201)
        self.client.force_authenticate(self.admin)
        day = self.now.date().isoformat()
        response = self.client.post("/api/masters/absences/", {
            "master": self.master.pk, "start_date": day, "end_date": day,
        }, format="json")
        self.assertEqual(response.status_code, 400, response.data)
        schedule = self.master.work_schedules.get()
        self.assertEqual(self.client.patch(f"/api/masters/schedules/{schedule.pk}/", {
            "end_time": "11:30",
        }, format="json").status_code, 400)
        self.assertEqual(self.client.patch(f"/api/masters/schedules/{schedule.pk}/", {
            "end_time": "16:00",
        }, format="json").status_code, 200)

    def test_master_schedule_uses_own_profile(self):
        self.client.force_authenticate(self.master_user)
        response = self.client.post("/api/masters/schedules/", {
            "master": self.other_master.pk, "weekday": (self.now.weekday() + 1) % 7,
            "start_time": "10:00", "end_time": "17:00",
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["master"], self.master.pk)
        own_url = f"/api/masters/schedules/{response.data['id']}/"
        self.assertEqual(self.client.patch(own_url, {"master": self.other_master.pk}, format="json").data["master"], self.master.pk)
        other_schedule = self.other_master.work_schedules.get()
        self.assertEqual(self.client.patch(f"/api/masters/schedules/{other_schedule.pk}/", {
            "end_time": "11:00",
        }, format="json").status_code, 404)

    def test_django_admin_uses_same_booking_service_and_preserves_history(self):
        self.client.force_login(self.admin)
        path = "/admin/bookings/booking/add/"
        self.assertEqual(self.client.get(path).status_code, 200)
        payload = {
            "client": self.client_user.pk, "master": self.master.pk, "workplace": self.workplace.pk,
            "service_ids": [self.service.pk], "start_at": "2026-12-04T11:00",
        }
        self.assertEqual(self.client.post(path, payload).status_code, 302)
        duplicate = self.client.post(path, payload)
        self.assertContains(duplicate, "занят")
        booking = Booking.objects.get()
        self.assertEqual(booking.total_price, 1500)
        self.assertEqual(booking.history.get().changed_by, self.admin)
        response = self.client.post("/admin/bookings/booking/", {
            "action": "mark_confirmed", "_selected_action": [booking.pk], "index": "0",
        })
        self.assertEqual(response.status_code, 302)
        booking.refresh_from_db()
        self.assertEqual(booking.status, Booking.Status.CONFIRMED)

    def test_admin_manages_catalog_and_gets_validation_for_bad_filters(self):
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.delete(f"/api/catalog/services/{self.service.pk}/").status_code, 409)
        self.assertEqual(self.client.get("/api/bookings/bookings/?master=oops").status_code, 400)
        self.assertEqual(self.client.get("/api/bookings/bookings/?date=2026-02-31").status_code, 400)
        self.assertEqual(self.client.get("/api/bookings/reviews/?rating=oops").status_code, 400)
        self.assertEqual(self.client.get("/api/masters/?service=oops").status_code, 400)

    def test_client_authenticates_edits_profile_and_refreshes_token(self):
        password = "Test-client-secret-24!"
        response = self.client.post("/api/auth/register/", {
            "email": "New@example.test", "password": password, "password2": password, "first_name": "Никита", "last_name": "Ефремов",
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        duplicate = self.client.post("/api/auth/register/", {
            "email": "NEW@example.test", "password": password, "password2": password, "first_name": "Никита", "last_name": "Ефремов",
        }, format="json")
        self.assertEqual(duplicate.status_code, 400)
        jwt = self.client.post("/api/auth/login/", {"email": "new@example.test", "password": password}).data
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {jwt['access']}")
        profile = self.client.patch("/api/auth/me/", {"first_name": "Никита", "role": "admin"})
        self.assertEqual(profile.data["role"], "client")
        self.assertEqual(profile.data["first_name"], "Никита")
        refresh = self.client.post("/api/auth/token/refresh/", {"refresh": jwt["refresh"]})
        self.assertIn("access", refresh.data)
