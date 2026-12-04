from django import forms
from django.contrib.auth import get_user_model

from catalog.models import Service, Workplace
from masters.models import Master

from .services import create_booking

User = get_user_model()


class AdminBookingForm(forms.Form):
    client = forms.ModelChoiceField(
        label="Клиент", queryset=User.objects.filter(role=User.Role.CLIENT, is_active=True),
    )
    master = forms.ModelChoiceField(
        label="Мастер", queryset=Master.objects.filter(is_active=True, user__is_active=True),
    )
    workplace = forms.ModelChoiceField(
        label="Рабочее место", queryset=Workplace.objects.filter(is_active=True),
    )
    service_ids = forms.ModelMultipleChoiceField(
        label="Услуги", queryset=Service.objects.filter(is_active=True),
    )
    start_at = forms.DateTimeField(
        label="Дата и время визита по Москве",
        widget=forms.DateTimeInput(attrs={"type": "datetime-local"}, format="%Y-%m-%dT%H:%M"),
    )
    comment = forms.CharField(label="Комментарий", required=False, widget=forms.Textarea)

    def save(self, actor):
        data = self.cleaned_data
        return create_booking(
            client=data["client"], master_id=data["master"].pk,
            workplace_id=data["workplace"].pk, services=list(data["service_ids"]),
            start_at=data["start_at"], comment=data["comment"], actor=actor,
        )
