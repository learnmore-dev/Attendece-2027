from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from accounts.models import EmployeeProfile
from utils.response import error_response, success_response

from .models import SocialEngagement
from .platforms import SOCIAL_PLATFORMS, VALID_PLATFORM_IDS
from .serializers import SocialEngageSerializer


def get_employee(request):
    try:
        return request.user.employee_profile, None
    except EmployeeProfile.DoesNotExist:
        return None, 'Employee profile not found'


class SocialEngageView(APIView):
    """Record that employee liked/followed a platform today (IST)."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE', status_code=status.HTTP_404_NOT_FOUND)

        serializer = SocialEngageSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Invalid data',
                error_code='VALIDATION_ERROR',
                details=serializer.errors,
            )

        platform_id = serializer.validated_data['platform_id']
        today = timezone.localdate()
        record, created = SocialEngagement.objects.get_or_create(
            employee=employee,
            platform_id=platform_id,
            engagement_date=today,
            defaults={'action': SocialEngagement.ACTION_LIKED},
        )

        return success_response(
            data={
                'platform_id': platform_id,
                'engagement_date': str(today),
                'already_marked': not created,
                'marked_at': record.created_at.isoformat(),
            },
            message='Marked done for today.' if created else 'Already marked for today.',
            status_code=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class SocialMyTodayView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE', status_code=status.HTTP_404_NOT_FOUND)

        today = timezone.localdate()
        liked = set(
            SocialEngagement.objects.filter(employee=employee, engagement_date=today).values_list(
                'platform_id', flat=True
            )
        )
        platforms = [
            {'id': p['id'], 'label': p['label'], 'liked_today': p['id'] in liked} for p in SOCIAL_PLATFORMS
        ]
        return success_response(
            data={
                'date': str(today),
                'platforms': platforms,
                'liked_platform_ids': sorted(liked),
                'liked_count': len(liked),
                'total_platforms': len(SOCIAL_PLATFORMS),
            }
        )