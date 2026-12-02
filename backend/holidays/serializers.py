from rest_framework import serializers
from .models import Holiday, OptionalHolidaySelection


class HolidaySerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(source='get_category_display', read_only=True)

    class Meta:
        model = Holiday
        fields = [
            'id', 'name', 'date', 'category', 'category_display',
            'description', 'optional_entitlement', 'is_active',
        ]


class OptionalHolidaySelectionSerializer(serializers.ModelSerializer):
    holiday = HolidaySerializer(read_only=True)

    class Meta:
        model = OptionalHolidaySelection
        fields = ['id', 'holiday', 'selected_at']