from rest_framework import serializers
from .models import Attendance, AttendanceCorrectionLog, AttendanceSettings


class AttendanceSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.full_name', read_only=True)
    employee_id = serializers.CharField(source='employee.employee_id', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = Attendance
        fields = [
            'id', 'employee_id', 'employee_name', 'date',
            'check_in', 'check_out', 'working_hours',
            'status', 'status_display', 'is_manual', 'notes',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'working_hours', 'created_at', 'updated_at']


class CheckInSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True)


class CheckOutSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True)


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
