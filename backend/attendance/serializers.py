from rest_framework import serializers
from .models import Attendance, AttendanceCorrectionLog, AttendanceSettings
from .status_messages import explain_attendance_status


class AttendanceSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.full_name', read_only=True)
    employee_id = serializers.CharField(source='employee.employee_id', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    status_reason = serializers.SerializerMethodField()
    location_display = serializers.SerializerMethodField()

    class Meta:
        model = Attendance
        fields = [
            'id', 'employee_id', 'employee_name', 'date',
            'check_in', 'check_in_latitude', 'check_in_longitude', 'check_in_accuracy_m',
            'check_in_address',
            'check_out', 'check_out_latitude', 'check_out_longitude', 'check_out_accuracy_m',
            'check_out_address',
            'working_hours', 'location_display',
            'status', 'status_display', 'status_reason', 'is_manual', 'notes',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'working_hours', 'created_at', 'updated_at']

    def get_status_reason(self, obj):
        return explain_attendance_status(obj)

    def get_location_display(self, obj):
        parts = []
        if obj.check_in_address:
            parts.append(f"In: {obj.check_in_address}")
        elif obj.check_in_latitude is not None and obj.check_in_longitude is not None:
            parts.append(
                f"In: {float(obj.check_in_latitude):.6f}, {float(obj.check_in_longitude):.6f}"
            )
        if obj.check_out_address:
            parts.append(f"Out: {obj.check_out_address}")
        elif obj.check_out_latitude is not None and obj.check_out_longitude is not None:
            parts.append(
                f"Out: {float(obj.check_out_latitude):.6f}, {float(obj.check_out_longitude):.6f}"
            )
        return ' · '.join(parts) if parts else ''

    def to_representation(self, instance):
        data = super().to_representation(instance)
        for key in (
            'check_in_latitude', 'check_in_longitude',
            'check_out_latitude', 'check_out_longitude', 'working_hours',
        ):
            if data.get(key) is not None:
                try:
                    data[key] = float(data[key])
                except (TypeError, ValueError):
                    pass
        return data


class CheckInSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True)
    latitude = serializers.FloatField(required=False, allow_null=True)
    longitude = serializers.FloatField(required=False, allow_null=True)
    accuracy_m = serializers.FloatField(required=False, allow_null=True)
    location_address = serializers.CharField(required=False, allow_blank=True, max_length=500)


class CheckOutSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True)
    latitude = serializers.FloatField(required=False, allow_null=True)
    longitude = serializers.FloatField(required=False, allow_null=True)
    accuracy_m = serializers.FloatField(required=False, allow_null=True)
    location_address = serializers.CharField(required=False, allow_blank=True, max_length=500)


class CorrectionLogSerializer(serializers.ModelSerializer):
    corrected_by_name = serializers.CharField(source='corrected_by.full_name', read_only=True)

    class Meta:
        model = AttendanceCorrectionLog
        fields = [
            'id', 'corrected_by_name', 'old_check_in', 'old_check_out',
            'new_check_in', 'new_check_out', 'old_status', 'new_status',
            'reason', 'corrected_at',
        ]


class AdminAttendanceUpdateSerializer(serializers.Serializer):
    check_in = serializers.DateTimeField(required=False, allow_null=True)
    check_out = serializers.DateTimeField(required=False, allow_null=True)
    status = serializers.ChoiceField(
        choices=Attendance.STATUS_CHOICES, required=False
    )
    notes = serializers.CharField(required=False, allow_blank=True)
    reason = serializers.CharField(required=False, allow_blank=True)

    def validate(self, data):
        check_in = data.get('check_in')
        check_out = data.get('check_out')
        if check_in and check_out and check_out <= check_in:
            raise serializers.ValidationError('Check-out must be after check-in.')
        return data


class AttendanceSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = AttendanceSettings
        fields = ['half_day_min_hours', 'full_day_min_hours', 'grace_period_mins']
