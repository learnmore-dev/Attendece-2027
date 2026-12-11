from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework import status

from accounts.models import EmployeeProfile
from holidays.models import Holiday
from .models import LeaveApplication, LeaveType
from .serializers import LeaveApplicationSerializer, LeaveApplySerializer, LeaveTypeSerializer
from .eligibility import get_applicable_leave_types
from .services import apply_leave, get_leave_summary
from utils.response import success_response, created_response, error_response
from utils.pagination import StandardPagination


def get_employee(request):
    try:
        return request.user.employee_profile, None
    except EmployeeProfile.DoesNotExist:
        return None, 'Employee profile not found'


class LeaveTypesView(APIView):
    """Leave types employee can apply for."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE',
                                  status_code=status.HTTP_404_NOT_FOUND)
        types = get_applicable_leave_types(employee)
        return success_response(data=LeaveTypeSerializer(types, many=True).data)


class LeaveSummaryView(APIView):
    """
    Balance summary for dashboard.
    Returns CL, Week Off, Mandatory Holiday, Optional Holiday balances.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE',
                                  status_code=status.HTTP_404_NOT_FOUND)
        today = timezone.localdate()
        year = int(request.query_params.get('year', today.year))
        month = int(request.query_params.get('month', today.month))
        summary = get_leave_summary(employee, year, month)
        return success_response(data=summary)


class LeaveApplyView(APIView):
    """Submit leave application."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE',
                                  status_code=status.HTTP_404_NOT_FOUND)

        serializer = LeaveApplySerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)

        d = serializer.validated_data
        try:
            lt = LeaveType.objects.get(pk=d['leave_type_id'], is_active=True)
        except LeaveType.DoesNotExist:
            return error_response(message='Invalid leave type', error_code='INVALID_LEAVE_TYPE')

        application, error = apply_leave(
            employee=employee,
            leave_type_id=d['leave_type_id'],
            start_date=d['start_date'],
            end_date=d['end_date'],
            reason=d['reason'],
            holiday_id=d.get('holiday_id'),
        )
        if error:
            return error_response(message=error, error_code='APPLY_ERROR')

        return created_response(
            data=LeaveApplicationSerializer(application).data,
            message='Leave application submitted successfully'
        )


class MyLeavesView(APIView):
    """List employee's own leave applications."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE',
                                  status_code=status.HTTP_404_NOT_FOUND)

        queryset = LeaveApplication.objects.filter(employee=employee)
        status_filter = request.query_params.get('status', '')
        if status_filter:
            queryset = queryset.filter(status=status_filter.upper())

        year = request.query_params.get('year', '')
        if year:
            queryset = queryset.filter(start_date__year=year)

        queryset = queryset.order_by('-applied_on')
        paginator = StandardPagination()
        page = paginator.paginate_queryset(queryset, request)
        return paginator.get_paginated_response(LeaveApplicationSerializer(page, many=True).data)


class HolidayListView(APIView):
    """List all holidays for a year."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        year = int(request.query_params.get('year', timezone.localdate().year))
        holidays = Holiday.objects.filter(date__year=year, is_active=True).order_by('date')

        employee = None
        try:
            employee = request.user.employee_profile
        except EmployeeProfile.DoesNotExist:
            pass

        data = []
        for h in holidays:
            item = {
                'id': h.id,
                'name': h.name,
                'date': str(h.date),
                'category': h.category,
                'description': h.description,
            }
            if employee and h.category == Holiday.CATEGORY_OPTIONAL:
                from .models import LeaveApplication
                item['is_applied'] = LeaveApplication.objects.filter(
                    employee=employee,
                    holiday=h,
                    status__in=[LeaveApplication.STATUS_PENDING, LeaveApplication.STATUS_APPROVED],
                ).exists()
            data.append(item)

        return success_response(data=data)
