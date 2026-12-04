from rest_framework import serializers


def integer_param(params, name, *, minimum=1, maximum=2**63 - 1):
    value = params.get(name)
    if value in ("", None):
        return None
    try:
        return serializers.IntegerField(min_value=minimum, max_value=maximum).run_validation(value)
    except serializers.ValidationError as error:
        raise serializers.ValidationError({name: error.detail}) from error


def date_param(params, name):
    value = params.get(name)
    if value in ("", None):
        return None
    try:
        return serializers.DateField().run_validation(value)
    except serializers.ValidationError as error:
        raise serializers.ValidationError({name: error.detail}) from error
