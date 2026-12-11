from rest_framework import serializers
from .models import LeaveType, LeaveBalance, LeaveApplication, LeaveTransaction


class LeaveTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveType
        fields = ['id', 'name', 'code', 'is_paid', 'description']


class AdminLeaveTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveType
        fields = [
            'id', 'name', 'code', 'is_paid', 'is_active', 'employee_can_apply',
            'applicable_to_intern', 'applicable_to_full_time', 'description',
        ]
        read_only_fields = ['id']

    def validate_code(self, value):
        return value.strip().upper().replace(' ', '_')


class LeaveBalanceSerializer(serializers.ModelSerializer):
    leave_type_name = serializers.CharField(source='leave_type.name', read_only=True)
    leave_type_code = serializers.CharField(source='leave_type.code', read_only=True)
    balance = serializers.DecimalField(max_digits=5, decimal_places=1, read_only=True)

    class Meta:
        model = LeaveBalance
        fields = [
            'id', 'leave_type', 'leave_type_name', 'leave_type_code',
            'year', 'allocated', 'consumed', 'balance',
        ]


class LeaveApplicationSerializer(serializers.ModelSerializer):
    leave_type_name = serializers.CharField(source='leave_type.name', read_only=True)
    leave_type_code = serializers.CharField(source='leave_type.code', read_only=True)
    employee_name = serializers.CharField(source='employee.user.full_name', read_only=True)
    employee_code = serializers.CharField(source='employee.employee_id', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    holiday_name = serializers.SerializerMethodField()

    class Meta:
        model = LeaveApplication
        fields = [
            'id', 'employee_code', 'employee_name',
            'leave_type', 'leave_type_name', 'leave_type_code',
            'start_date', 'end_date', 'days',
            'reason', 'status', 'status_display',
            'applied_on', 'admin_comment',
            'holiday', 'holiday_name',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'applied_on', 'created_at', 'updated_at']

    def get_holiday_name(self, obj):
        if obj.holiday_id:
            return obj.holiday.name
        return None


class LeaveApplySerializer(serializers.Serializer):
    leave_type_id = serializers.IntegerField()
    start_date = serializers.DateField()
    end_date = serializers.DateField(required=False)
    reason = serializers.CharField(required=False, allow_blank=True, default='')
    holiday_id = serializers.IntegerField(required=False, allow_null=True)

    def validate(self, data):
        lt = LeaveType.objects.filter(pk=data.get('leave_type_id')).first()
        if not lt:
            raise serializers.ValidationError({'leave_type_id': 'Invalid leave type.'})

        code = lt.code

        # Holiday-based leave: date comes from admin holiday calendar
        if code in ('MANDATORY_HOLIDAY', 'OPTIONAL_HOLIDAY'):
            if not data.get('holiday_id'):
                raise serializers.ValidationError(
                    {'holiday_id': 'Please select a holiday from the list.'}
                )
            # end_date = start_date for single-day holiday
            data['end_date'] = data['start_date']
            return data

        # Regular leave
        end = data.get('end_date') or data['start_date']
        data['end_date'] = end

        if end < data['start_date']:
            raise serializers.ValidationError(
                {'end_date': 'End date cannot be before start date.'}
            )

        # CL must be 1 day
        if code == 'CL' and data['start_date'] != data['end_date']:
            raise serializers.ValidationError(
                {'end_date': 'Casual leave allows a single day only.'}
            )

        reason = (data.get('reason') or '').strip()
        if len(reason) < 3:
            raise serializers.ValidationError({'reason': 'Reason must be at least 3 characters.'})
        data['reason'] = reason
        return data


class AdminLeaveActionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=['approve', 'reject'])
    admin_comment = serializers.CharField(required=False, allow_blank=True, default='')


class AdminLeaveBalanceAdjustSerializer(serializers.Serializer):
    employee_id = serializers.IntegerField()
    leave_type_code = serializers.CharField(max_length=30)
    year = serializers.IntegerField(min_value=2000, max_value=2100)
    available = serializers.DecimalField(
        max_digits=5, decimal_places=1, required=False, allow_null=True
    )
    allocated = serializers.DecimalField(
        max_digits=5, decimal_places=1, required=False, allow_null=True
    )
    consumed = serializers.DecimalField(
        max_digits=5, decimal_places=1, required=False, allow_null=True
    )

    def validate_leave_type_code(self, value):
        return value.strip().upper().replace(' ', '_')

    def validate(self, data):
        if (
            data.get('available') is None
            and data.get('allocated') is None
            and data.get('consumed') is None
        ):
            raise serializers.ValidationError(
                'Set available (recommended), or allocated / consumed.'
            )
        return data
