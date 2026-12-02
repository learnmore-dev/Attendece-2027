from rest_framework import serializers
from .models import LeaveType, LeaveBalance, LeaveApplication, LeaveTransaction


class LeaveTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveType
        fields = ['id', 'name', 'code', 'is_paid', 'description']


class LeaveBalanceSerializer(serializers.ModelSerializer):
    leave_type_name = serializers.CharField(source='leave_type.name', read_only=True)
    leave_type_code = serializers.CharField(source='leave_type.code', read_only=True)
    balance = serializers.DecimalField(max_digits=5, decimal_places=1, read_only=True)

    class Meta:
        model = LeaveBalance
        fields = [
            'id', 'leave_type', 'leave_type_name', 'leave_type_code',
            'year', 'month', 'allocated', 'consumed', 'balance'
        ]


class LeaveApplicationSerializer(serializers.ModelSerializer):
    leave_type_name = serializers.CharField(source='leave_type.name', read_only=True)
    employee_name = serializers.CharField(source='employee.user.full_name', read_only=True)
    employee_id = serializers.CharField(source='employee.employee_id', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = LeaveApplication
        fields = [
            'id', 'employee_id', 'employee_name', 'leave_type', 'leave_type_name',
            'start_date', 'end_date', 'days', 'reason', 'status', 'status_display',
            'applied_on', 'admin_comment', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'applied_on', 'created_at', 'updated_at']


class LeaveApplySerializer(serializers.Serializer):
    leave_type_id = serializers.IntegerField()
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    reason = serializers.CharField(min_length=5)

    def validate(self, data):
        if data['end_date'] < data['start_date']:
            raise serializers.ValidationError('End date must be on or after start date.')
        return data

    def validate_leave_type_id(self, value):
        if not LeaveType.objects.filter(pk=value).exists():
            raise serializers.ValidationError('Invalid leave type.')
        return value


class AdminLeaveActionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=['approve', 'reject'])
    admin_comment = serializers.CharField(required=False, allow_blank=True)
