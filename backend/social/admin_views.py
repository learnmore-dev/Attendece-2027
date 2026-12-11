from datetime import datetime

from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from accounts.models import EmployeeProfile
from accounts.permissions import IsAdminUser
from utils.response import error_response, success_response

from .models import SocialEngagement
from .platforms import SOCIAL_PLATFORMS


def _parse_date(param):
    if not param:
        return timezone.localdate()
    try:
        return datetime.strptime(param.strip()[:10], '%Y-%m-%d').date()
    except ValueError:
        return None


class AdminSocialDailyReportView(APIView):
    """Who marked social like/follow today (or chosen date)."""

    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        day = _parse_date(request.query_params.get('date'))
        if day is None:
            return error_response(message='Invalid date. Use YYYY-MM-DD.', error_code='BAD_DATE')

        platform_meta = SOCIAL_PLATFORMS
        all_ids = [p['id'] for p in platform_meta]

        employees = (
            EmployeeProfile.objects.filter(is_active=True)
            .select_related('user')
            .order_by('employee_id')
        )

        engagement_qs = SocialEngagement.objects.filter(engagement_date=day)
        platform_by_employee = {}
        for row in engagement_qs.values_list('employee_id', 'platform_id'):
            eid, pid = row
            platform_by_employee.setdefault(eid, []).append(pid)

        rows = []
        engaged_any = 0
        engaged_all = 0
        not_engaged = []

        for emp in employees:
            liked = sorted(platform_by_employee.get(emp.id, []))
            count = len(liked)
            all_done = count == len(all_ids)
            if count > 0:
                engaged_any += 1
            if all_done:
                engaged_all += 1
            if count == 0:
                not_engaged.append(
                    {'employee_id': emp.employee_id, 'full_name': emp.user.full_name}
                )
            rows.append(
                {
                    'id': emp.id,
                    'employee_id': emp.employee_id,
                    'full_name': emp.user.full_name,
                    'department': emp.department or '',
                    'platforms_liked': liked,
                    'liked_count': count,
                    'all_platforms_done': all_done,
                }
            )

        return success_response(
            data={
                'date': str(day),
                'platforms': platform_meta,
                'employees': rows,
                'not_engaged_today': not_engaged,
                'summary': {
                    'total_active_employees': employees.count(),
                    'engaged_at_least_one': engaged_any,
                    'engaged_all_platforms': engaged_all,
                    'not_engaged_count': len(not_engaged),
                },
            }
        )