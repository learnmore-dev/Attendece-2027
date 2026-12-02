from datetime import datetime

from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated

from accounts.permissions import IsAdminUser
from utils.response import error_response
from .services import (
    export_daily_attendance,
    export_monthly_attendance,
    export_pending,
    export_leave_report,
    export_department_wise,
)


class AdminReportsView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        report = request.query_params.get('report', 'daily')
        fmt = request.query_params.get('format', 'xlsx').lower()
        target_date = request.query_params.get('date')
        if target_date:
            try:
                target_date = datetime.strptime(target_date, '%Y-%m-%d').date()
            except ValueError:
                return error_response(message='Invalid date format. Use YYYY-MM-DD')
        else:
            target_date = timezone.localdate()

        year = int(request.query_params.get('year', target_date.year))
        month = int(request.query_params.get('month', target_date.month))

        if fmt not in ('xlsx', 'pdf'):
            return error_response(message='Supported formats: xlsx, pdf')

        exporters = {
            'daily': lambda: export_daily_attendance(target_date, fmt),
            'monthly': lambda: export_monthly_attendance(year, month, fmt),
            'pending': lambda: export_pending(fmt),
            'leave': lambda: export_leave_report(fmt),
            'department': lambda: export_department_wise(target_date),
        }

        if report not in exporters:
            return error_response(
                message='Unknown report. Use daily|monthly|pending|leave|department'
            )
        return exporters[report]()