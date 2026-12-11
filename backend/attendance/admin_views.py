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
from utils.file_download import BypassDrfFormatParamMixin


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
        from leaves.models import LeaveApplication
        today = timezone.localdate()
        view_year = int(request.query_params.get('year', today.year))
        view_month = int(request.query_params.get('month', today.month))

        total_employees = EmployeeProfile.objects.filter(is_active=True).count()
        today_records = Attendance.objects.filter(date=today).select_related('employee__user')

        on_leave_ids = set(
            today_records.filter(status=Attendance.STATUS_LEAVE).values_list('employee_id', flat=True)
        )
        approved_today = LeaveApplication.objects.filter(
            status=LeaveApplication.STATUS_APPROVED,
            start_date__lte=today,
            end_date__gte=today,
        ).select_related('employee__user', 'leave_type')
        for app in approved_today.exclude(leave_type__code='WEEK_OFF'):
            on_leave_ids.add(app.employee_id)

        data = {
            'total_employees': total_employees,
            'present_today': today_records.filter(status=Attendance.STATUS_PRESENT).count(),
            'half_day_today': today_records.filter(status=Attendance.STATUS_HALF_DAY).count(),
            'absent_today': today_records.filter(status=Attendance.STATUS_ABSENT).count(),
            'pending_checkouts': today_records.filter(status=Attendance.STATUS_PENDING).count(),
            'on_leave_today': len(on_leave_ids),
            'week_off_today': today_records.filter(status=Attendance.STATUS_WEEK_OFF).count(),
            'today': str(today),
            'view_year': view_year,
            'view_month': view_month,
            'pending_leave_count': LeaveApplication.objects.filter(
                status=LeaveApplication.STATUS_PENDING
            ).count(),
        }

        # Monthly attendance percentage
        from django.db.models import Count
        import calendar
        days_in_month = calendar.monthrange(view_year, view_month)[1]
        month_qs = Attendance.objects.filter(date__month=view_month, date__year=view_year)
        month_records = month_qs.filter(status=Attendance.STATUS_PRESENT).count()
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

        month_all = month_qs
        data['attendance_summary'] = {
            'present': month_all.filter(status=Attendance.STATUS_PRESENT).count(),
            'absent': month_all.filter(status=Attendance.STATUS_ABSENT).count(),
            'leave': month_all.filter(status=Attendance.STATUS_LEAVE).count(),
            'week_off': month_all.filter(status=Attendance.STATUS_WEEK_OFF).count(),
            'total_days': days_in_month,
        }

        today_qs = today_records.select_related('employee__user')

        def today_row(record):
            return {
                'attendance_id': record.id,
                'employee_name': record.employee.user.full_name,
                'employee_code': record.employee.employee_id,
                'department': record.employee.department or '',
                'status': record.status,
                'status_display': record.get_status_display(),
                'check_in': record.check_in.isoformat() if record.check_in else None,
                'check_out': record.check_out.isoformat() if record.check_out else None,
                'check_in_latitude': float(record.check_in_latitude)
                if record.check_in_latitude is not None
                else None,
                'check_in_longitude': float(record.check_in_longitude)
                if record.check_in_longitude is not None
                else None,
                'check_in_accuracy_m': record.check_in_accuracy_m,
                'check_in_address': record.check_in_address or '',
                'check_out_address': record.check_out_address or '',
                'check_out_latitude': float(record.check_out_latitude)
                if record.check_out_latitude is not None
                else None,
                'check_out_longitude': float(record.check_out_longitude)
                if record.check_out_longitude is not None
                else None,
                'working_hours': float(record.working_hours)
                if record.working_hours is not None
                else None,
            }

        on_leave_rows = []
        att_map = {r.employee_id: r for r in today_qs}
        for app in approved_today:
            if app.employee_id in on_leave_ids:
                rec = att_map.get(app.employee_id)
                if rec and rec.status == Attendance.STATUS_LEAVE:
                    on_leave_rows.append(today_row(rec))
                else:
                    on_leave_rows.append({
                        'attendance_id': rec.id if rec else None,
                        'employee_name': app.employee.user.full_name,
                        'employee_code': app.employee.employee_id,
                        'department': app.employee.department or '',
                        'status': 'LEAVE',
                        'status_display': f'Leave · {app.leave_type.name}',
                        'check_in': rec.check_in.isoformat() if rec and rec.check_in else None,
                        'check_out': rec.check_out.isoformat() if rec and rec.check_out else None,
                        'check_in_latitude': float(rec.check_in_latitude)
                        if rec and rec.check_in_latitude is not None
                        else None,
                        'check_in_longitude': float(rec.check_in_longitude)
                        if rec and rec.check_in_longitude is not None
                        else None,
                        'check_in_accuracy_m': rec.check_in_accuracy_m if rec else None,
                        'check_in_address': rec.check_in_address if rec else '',
                        'check_out_address': rec.check_out_address if rec else '',
                    })
        seen_leave = set()
        unique_on_leave = []
        for row in on_leave_rows:
            if row['employee_code'] in seen_leave:
                continue
            seen_leave.add(row['employee_code'])
            unique_on_leave.append(row)

        data['today_breakdown'] = {
            'present_today': [today_row(r) for r in today_qs.filter(status=Attendance.STATUS_PRESENT)],
            'absent_today': [today_row(r) for r in today_qs.filter(status=Attendance.STATUS_ABSENT)],
            'half_day_today': [today_row(r) for r in today_qs.filter(status=Attendance.STATUS_HALF_DAY)],
            'pending_checkouts': [today_row(r) for r in today_qs.filter(status=Attendance.STATUS_PENDING)],
            'on_leave_today': unique_on_leave,
            'week_off_today': [today_row(r) for r in today_qs.filter(status=Attendance.STATUS_WEEK_OFF)],
        }

        att_by_emp = {r.employee_id: r for r in today_qs}
        all_emp_rows = []
        for emp in EmployeeProfile.objects.filter(is_active=True).select_related('user'):
            rec = att_by_emp.get(emp.id)
            if rec:
                all_emp_rows.append(today_row(rec))
            else:
                all_emp_rows.append({
                    'attendance_id': None,
                    'employee_name': emp.user.full_name,
                    'employee_code': emp.employee_id,
                    'department': emp.department or '',
                    'status': 'NO_RECORD',
                    'status_display': 'No mark today',
                    'check_in': None,
                    'check_out': None,
                    'check_in_latitude': None,
                    'check_in_longitude': None,
                    'check_in_accuracy_m': None,
                })
        data['today_breakdown']['total_employees'] = all_emp_rows

        recent_qs = (
            Attendance.objects.filter(check_in__isnull=False)
            .select_related('employee__user')
            .order_by('-check_in')[:6]
        )
        activities = [
            {
                'title': (
                    'Attendance Checked Out'
                    if r.check_out
                    else 'Attendance Checked In'
                ),
                'employee_name': r.employee.user.full_name,
                'date': str(r.date),
                'time': (r.check_out or r.check_in).strftime('%I:%M %p'),
                'tag': 'Normal' if r.check_out else 'On Time',
                'location': (
                    r.check_in_address
                    if not r.check_out
                    else (r.check_out_address or r.check_in_address)
                ),
            }
            for r in recent_qs
        ]
        for app in LeaveApplication.objects.select_related('employee__user', 'leave_type').order_by('-applied_on')[:4]:
            activities.append({
                'title': f'Leave {app.get_status_display()} · {app.leave_type.name}',
                'employee_name': app.employee.user.full_name,
                'date': str(app.start_date),
                'time': app.applied_on.strftime('%I:%M %p'),
                'tag': 'Pending' if app.status == LeaveApplication.STATUS_PENDING else 'Approved',
            })
        activities.sort(key=lambda x: x.get('time', ''), reverse=True)
        data['recent_activities'] = activities[:10]

        return success_response(data=data)


class AdminAttendanceMonthlyExportView(BypassDrfFormatParamMixin, APIView):
    """Monthly attendance Excel — same path prefix as attendance list (avoids routing issues)."""
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        from datetime import datetime
        from reports.services import (
            export_daily_attendance,
            export_department_wise,
            export_leave_report,
            export_monthly_attendance,
            export_pending,
        )

        report = (request.query_params.get('report') or 'monthly').lower()
        fmt = (
            request.query_params.get('file_format')
            or request.query_params.get('format')
            or getattr(getattr(request, '_request', request), '_export_file_format', None)
            or 'xlsx'
        ).lower()
        if fmt not in ('xlsx', 'pdf'):
            return error_response(message='Supported formats: xlsx, pdf')

        try:
            if report == 'monthly':
                try:
                    year = int(request.query_params.get('year'))
                    month = int(request.query_params.get('month'))
                except (TypeError, ValueError):
                    return error_response(
                        message='year and month are required (e.g. year=2026&month=12)'
                    )
                employee_id = request.query_params.get('employee', '').strip() or None
                return export_monthly_attendance(year, month, fmt, employee_id=employee_id)

            if report == 'daily':
                date_str = request.query_params.get('date')
                target_date = (
                    datetime.strptime(date_str, '%Y-%m-%d').date()
                    if date_str
                    else timezone.localdate()
                )
                return export_daily_attendance(target_date, fmt)
            if report == 'pending':
                return export_pending(fmt)
            if report == 'leave':
                return export_leave_report(fmt)
            if report == 'department':
                date_str = request.query_params.get('date')
                target_date = (
                    datetime.strptime(date_str, '%Y-%m-%d').date()
                    if date_str
                    else timezone.localdate()
                )
                return export_department_wise(target_date)
        except ValueError:
            return error_response(message='Invalid date format. Use YYYY-MM-DD')
        except Exception as e:
            return error_response(message=f'Export failed: {e}')

        return error_response(
            message=f'Unknown report "{report}". Use monthly|daily|pending|leave|department'
        )


def models_Q_present():
    from django.db.models import Q
    return Q(status=Attendance.STATUS_PRESENT)
