from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework import status

from accounts.models import EmployeeProfile
from accounts.permissions import IsAdminUser
from .models import Attendance, AttendanceCorrectionLog
from .serializers import (
    AttendanceSerializer, AdminAttendanceUpdateSerializer, CorrectionLogSerializer
)
from .services import admin_correct_attendance
from utils.response import success_response, created_response, error_response
from utils.pagination import StandardPagination


class AdminAttendanceListView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        queryset = Attendance.objects.select_related('employee__user').all()

        employee_id = request.query_params.get('employee', '')
        if employee_id:
            queryset = queryset.filter(employee__id=employee_id)

        date = request.query_params.get('date', '')
        if date:
            queryset = queryset.filter(date=date)

        month = request.query_params.get('month', '')
        year = request.query_params.get('year', '')
        if month and year:
            queryset = queryset.filter(date__month=month, date__year=year)

        status_filter = request.query_params.get('status', '')
        if status_filter:
            queryset = queryset.filter(status=status_filter.upper())

        queryset = queryset.order_by('-date', 'employee__employee_id')
        paginator = StandardPagination()
        page = paginator.paginate_queryset(queryset, request)
        serializer = AttendanceSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    def post(self, request):
        """Manual attendance entry."""
        employee_id = request.data.get('employee_id')
        date = request.data.get('date')
        check_in = request.data.get('check_in')
        check_out = request.data.get('check_out')
        status_val = request.data.get('status', '')
        notes = request.data.get('notes', '')

        if not employee_id or not date:
            return error_response(message='employee_id and date are required')

        employee = get_object_or_404(EmployeeProfile, pk=employee_id)

        if Attendance.objects.filter(employee=employee, date=date).exists():
            return error_response(
                message='Attendance record already exists for this date',
                error_code='DUPLICATE'
            )

        from .services import calculate_working_hours, determine_status
        from django.utils.dateparse import parse_datetime

        ci = parse_datetime(check_in) if check_in else None
        co = parse_datetime(check_out) if check_out else None
        wh = calculate_working_hours(ci, co)
        st = status_val.upper() if status_val else determine_status(wh, ci, co)

        record = Attendance.objects.create(
            employee=employee, date=date,
            check_in=ci, check_out=co,
            working_hours=wh, status=st,
            is_manual=True, notes=notes
        )
        return created_response(
            data=AttendanceSerializer(record).data,
            message='Attendance created successfully'
        )


class AdminAttendanceDetailView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get_object(self, pk):
        return get_object_or_404(Attendance.objects.select_related('employee__user'), pk=pk)

    def get(self, request, pk):
        record = self.get_object(pk)
        return success_response(data=AttendanceSerializer(record).data)

    def put(self, request, pk):
        record = self.get_object(pk)
        serializer = AdminAttendanceUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)

        updated = admin_correct_attendance(
            attendance=record,
            admin_user=request.user,
            new_check_in=serializer.validated_data.get('check_in'),
            new_check_out=serializer.validated_data.get('check_out'),
            new_status=serializer.validated_data.get('status'),
            reason=serializer.validated_data.get('reason', ''),
        )
        return success_response(
            data=AttendanceSerializer(updated).data,
            message='Attendance updated successfully'
        )

    def patch(self, request, pk):
        return self.put(request, pk)

    def delete(self, request, pk):
        record = self.get_object(pk)
        record.delete()
        return success_response(message='Attendance record deleted')


class AdminResolvePendingView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def post(self, request, pk):
        record = get_object_or_404(Attendance, pk=pk, status=Attendance.STATUS_PENDING)
        serializer = AdminAttendanceUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)

        updated = admin_correct_attendance(
            attendance=record,
            admin_user=request.user,
            new_check_in=serializer.validated_data.get('check_in'),
            new_check_out=serializer.validated_data.get('check_out'),
            reason=serializer.validated_data.get('reason', 'Admin resolved pending attendance'),
        )
        return success_response(
            data=AttendanceSerializer(updated).data,
            message='Pending attendance resolved'
        )


class AdminPendingListView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        queryset = Attendance.objects.filter(
            status=Attendance.STATUS_PENDING
        ).select_related('employee__user').order_by('-date')

        paginator = StandardPagination()
        page = paginator.paginate_queryset(queryset, request)
        serializer = AttendanceSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class AdminCorrectionLogView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        queryset = AttendanceCorrectionLog.objects.select_related(
            'attendance__employee__user', 'corrected_by'
        ).order_by('-corrected_at')

        attendance_id = request.query_params.get('attendance_id', '')
        if attendance_id:
            queryset = queryset.filter(attendance_id=attendance_id)

        paginator = StandardPagination()
        page = paginator.paginate_queryset(queryset, request)
        serializer = CorrectionLogSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class AdminDashboardView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        from accounts.models import EmployeeProfile
        today = timezone.localdate()

        total_employees = EmployeeProfile.objects.filter(is_active=True).count()
        today_records = Attendance.objects.filter(date=today)

        data = {
            'total_employees': total_employees,
            'present_today': today_records.filter(status=Attendance.STATUS_PRESENT).count(),
            'half_day_today': today_records.filter(status=Attendance.STATUS_HALF_DAY).count(),
            'absent_today': today_records.filter(status=Attendance.STATUS_ABSENT).count(),
            'pending_checkouts': today_records.filter(status=Attendance.STATUS_PENDING).count(),
            'on_leave_today': today_records.filter(status=Attendance.STATUS_LEAVE).count(),
            'week_off_today': today_records.filter(status=Attendance.STATUS_WEEK_OFF).count(),
            'today': str(today),
        }

        # Monthly attendance percentage
        from django.db.models import Count
        import calendar
        days_in_month = calendar.monthrange(today.year, today.month)[1]
        month_records = Attendance.objects.filter(
            date__month=today.month, date__year=today.year,
            status=Attendance.STATUS_PRESENT
        ).count()
        expected = total_employees * days_in_month
        data['monthly_attendance_pct'] = round(
            (month_records / expected * 100) if expected > 0 else 0, 1
        )

        # Chart: last 6 months present vs absent counts
        from django.db.models import Count
        trends = []
        for i in range(5, -1, -1):
            m = today.month - i
            y = today.year
            while m < 1:
                m += 12
                y -= 1
            month_qs = Attendance.objects.filter(date__month=m, date__year=y)
            trends.append({
                'month': m,
                'year': y,
                'present': month_qs.filter(status=Attendance.STATUS_PRESENT).count(),
                'absent': month_qs.filter(status=Attendance.STATUS_ABSENT).count(),
                'leave': month_qs.filter(status=Attendance.STATUS_LEAVE).count(),
            })
        data['monthly_trends'] = trends

        dept_stats = (
            Attendance.objects.filter(date=today)
            .values('employee__department')
            .annotate(
                present=Count('id', filter=models_Q_present()),
            )
        )
        data['department_today'] = [
            {
                'department': row['employee__department'] or 'Unassigned',
                'records': row['present'],
            }
            for row in dept_stats
        ]

        from leaves.models import LeaveApplication
        leave_stats = LeaveApplication.objects.values('status').annotate(c=Count('id'))
        data['leave_stats'] = {row['status']: row['c'] for row in leave_stats}

        return success_response(data=data)


def models_Q_present():
    from django.db.models import Q
    return Q(status=Attendance.STATUS_PRESENT)
