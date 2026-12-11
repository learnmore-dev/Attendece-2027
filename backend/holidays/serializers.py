from rest_framework import serializers
from .models import Holiday, OptionalHolidaySelection


class HolidaySerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(source='get_category_display', read_only=True)

    class Meta:
        model = Holiday
        fields = [
            'id', 'name', 'date', 'category', 'category_display',
            'description', 'is_active', 'created_at',
        ]
        read_only_fields = ['id', 'created_at']

    def validate_date(self, value):
        return value


class OptionalHolidaySelectionSerializer(serializers.ModelSerializer):
    holiday_name = serializers.CharField(source='holiday.name', read_only=True)
    holiday_date = serializers.DateField(source='holiday.date', read_only=True)

    class Meta:
        model = OptionalHolidaySelection
        fields = ['id', 'holiday', 'holiday_name', 'holiday_date', 'selected_at']
