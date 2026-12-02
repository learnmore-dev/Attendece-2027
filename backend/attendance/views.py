from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework import status

from accounts.models import EmployeeProfile
from .models import Attendance
from .serializers import AttendanceSerializer, CheckInSerializer, CheckOutSerializer
from .services import process_check_in, process_check_out
from utils.response import success_response, error_response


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
        serializer.is_valid()
        notes = serializer.validated_data.get('notes', '') if serializer.is_valid() else ''

        record, error = process_check_in(employee, notes=notes)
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
        serializer.is_valid()
        notes = serializer.validated_data.get('notes', '') if serializer.is_valid() else ''

        record, error = process_check_out(employee, notes=notes)
        if error:
            return error_response(message=error, error_code='CHECK_OUT_ERROR')

        return success_response(
            data=AttendanceSerializer(record).data,
            message='Checked out successfully'
        )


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
