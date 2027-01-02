from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework import status

from accounts.models import EmployeeProfile
from .models import Attendance
from .serializers import (
    AttendanceSerializer,
    AttendanceSettingsSerializer,
    CheckInSerializer,
    CheckOutSerializer,
)
from .models import AttendanceSettings
from .services import process_check_in, process_check_out
from .status_messages import explain_attendance_status, format_duration_label
from utils.response import success_response, error_response
from utils.geofence import location_allowed_for_employee


def get_employee(request):
    try:
        return request.user.employee_profile, None
    except EmployeeProfile.DoesNotExist:
        return None, 'Employee profile not found'


class CheckInView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE',
                                  status_code=status.HTTP_404_NOT_FOUND)

        serializer = CheckInSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Invalid check-in data',
                error_code='VALIDATION_ERROR',
                details=serializer.errors,
            )
        data = serializer.validated_data
        geo = location_allowed_for_employee(
            employee, data.get('latitude'), data.get('longitude')
        )
        if geo:
            msg, code = geo
            return error_response(message=msg, error_code=code, status_code=status.HTTP_403_FORBIDDEN)

        record, error = process_check_in(
            employee,
            notes=data.get('notes', ''),
            latitude=data.get('latitude'),
            longitude=data.get('longitude'),
            accuracy_m=data.get('accuracy_m'),
            location_address=data.get('location_address', ''),
        )
        if error:
            return error_response(message=error, error_code='CHECK_IN_ERROR')

        return success_response(
            data=AttendanceSerializer(record).data,
            message='Checked in successfully',
            status_code=status.HTTP_201_CREATED
        )


class CheckOutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE',
                                  status_code=status.HTTP_404_NOT_FOUND)

        serializer = CheckOutSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Invalid check-out data',
                error_code='VALIDATION_ERROR',
                details=serializer.errors,
            )
        data = serializer.validated_data
        geo = location_allowed_for_employee(
            employee, data.get('latitude'), data.get('longitude')
        )
        if geo:
            msg, code = geo
            return error_response(message=msg, error_code=code, status_code=status.HTTP_403_FORBIDDEN)

        record, error = process_check_out(
            employee,
            notes=data.get('notes', ''),
            latitude=data.get('latitude'),
            longitude=data.get('longitude'),
            accuracy_m=data.get('accuracy_m'),
            location_address=data.get('location_address', ''),
        )
        if error:
            return error_response(message=error, error_code='CHECK_OUT_ERROR')

        msg = explain_attendance_status(record)
        if msg:
            dur = format_duration_label(record.working_hours)
            msg = f'Checked out · {dur}. {msg}'
        else:
            msg = 'Checked out successfully'

        return success_response(data=AttendanceSerializer(record).data, message=msg)


class TodayAttendanceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE',
                                  status_code=status.HTTP_404_NOT_FOUND)

        today = timezone.localdate()
        record = Attendance.objects.filter(employee=employee, date=today).first()
        data = AttendanceSerializer(record).data if record else None
        return success_response(data=data)


class AttendanceHistoryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE',
                                  status_code=status.HTTP_404_NOT_FOUND)

        try:
            month = int(request.query_params.get('month', timezone.localdate().month))
            year = int(request.query_params.get('year', timezone.localdate().year))
        except (ValueError, TypeError):
            return error_response(message='Invalid month or year', error_code='INVALID_PARAMS')

        records = Attendance.objects.filter(
            employee=employee, date__month=month, date__year=year
        ).order_by('date')

        serializer = AttendanceSerializer(records, many=True)
        return success_response(data=serializer.data)


class MonthlySummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE',
                                  status_code=status.HTTP_404_NOT_FOUND)

        try:
            month = int(request.query_params.get('month', timezone.localdate().month))
            year = int(request.query_params.get('year', timezone.localdate().year))
        except (ValueError, TypeError):
            return error_response(message='Invalid month or year', error_code='INVALID_PARAMS')

        records = Attendance.objects.filter(
            employee=employee, date__month=month, date__year=year
        )

        summary = {
            'month': month,
            'year': year,
            'present': records.filter(status=Attendance.STATUS_PRESENT).count(),
            'half_day': records.filter(status=Attendance.STATUS_HALF_DAY).count(),
            'leave': records.filter(status=Attendance.STATUS_LEAVE).count(),
            'absent': records.filter(status=Attendance.STATUS_ABSENT).count(),
            'pending': records.filter(status=Attendance.STATUS_PENDING).count(),
            'week_off': records.filter(status=Attendance.STATUS_WEEK_OFF).count(),
            'holiday': records.filter(status=Attendance.STATUS_HOLIDAY).count(),
            'total_working_hours': sum(
                float(r.working_hours) for r in records if r.working_hours
            ),
        }
        return success_response(data=summary)


class AttendanceSettingsView(APIView):
    """Thresholds shown in mobile app (5h / 9h rules)."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        settings = AttendanceSettings.get_settings()
        return success_response(data=AttendanceSettingsSerializer(settings).data)
