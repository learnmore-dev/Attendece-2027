from datetime import datetime

from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from accounts.permissions import IsAdminUser
from utils.response import error_response
from utils.file_download import BypassDrfFormatParamMixin
from .services import (
    export_daily_attendance,
    export_monthly_attendance,
    export_pending,
    export_leave_report,
    export_department_wise,
)


class AdminReportsView(BypassDrfFormatParamMixin, APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        report = request.query_params.get('report', 'daily')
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
                    return error_response(message='year and month are required for monthly export')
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
            message='Unknown report. Use daily|monthly|pending|leave|department'
        )