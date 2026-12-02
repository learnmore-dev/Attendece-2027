from django.db.models import Q
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework import status

from accounts.models import EmployeeProfile
from holidays.models import Holiday, OptionalHolidaySelection
from .models import LeaveApplication, LeaveBalance, LeaveType
from .serializers import (
    LeaveApplicationSerializer, LeaveApplySerializer,
    LeaveBalanceSerializer, LeaveTypeSerializer
)
from .services import apply_leave
from utils.response import success_response, created_response, error_response
from utils.pagination import StandardPagination


def get_employee(request):
    try:
        return request.user.employee_profile, None
    except EmployeeProfile.DoesNotExist:
        return None, 'Employee profile not found'


class LeaveTypesView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        types = LeaveType.objects.exclude(code__in=['LOP', 'OPTIONAL_HOLIDAY'])
        return success_response(data=LeaveTypeSerializer(types, many=True).data)


class LeaveApplyView(APIView):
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
        application, error = apply_leave(
            employee=employee,
            leave_type_id=d['leave_type_id'],
            start_date=d['start_date'],
            end_date=d['end_date'],
            reason=d['reason'],
        )
        if error:
            return error_response(message=error, error_code='APPLY_ERROR')

        return created_response(
            data=LeaveApplicationSerializer(application).data,
            message='Leave application submitted successfully'
        )


class MyLeavesView(APIView):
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

        queryset = queryset.order_by('-applied_on')
        paginator = StandardPagination()
        page = paginator.paginate_queryset(queryset, request)
        serializer = LeaveApplicationSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class LeaveBalanceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE',
                                  status_code=status.HTTP_404_NOT_FOUND)

        today = timezone.localdate()
        year = int(request.query_params.get('year', today.year))
        month = int(request.query_params.get('month', today.month))

        balances = LeaveBalance.objects.filter(
            employee=employee,
            year=year,
        ).filter(
            Q(month=month) | Q(month__isnull=True, leave_type__code='LOP')
        ).select_related('leave_type')

        serializer = LeaveBalanceSerializer(balances, many=True)
        return success_response(data=serializer.data)


class HolidayListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        year = int(request.query_params.get('year', timezone.localdate().year))
        holidays = Holiday.objects.filter(date__year=year, is_active=True).order_by('date')

        data = []
        employee = None
        try:
            employee = request.user.employee_profile
        except EmployeeProfile.DoesNotExist:
            pass

        for h in holidays:
            item = {
                'id': h.id,
                'name': h.name,
                'date': str(h.date),
                'category': h.category,
                'description': h.description,
            }
            if employee and h.category == Holiday.CATEGORY_OPTIONAL:
                item['is_selected'] = OptionalHolidaySelection.objects.filter(
                    employee=employee, holiday=h
                ).exists()
            data.append(item)

        return success_response(data=data)


class SelectOptionalHolidayView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        employee, err = get_employee(request)
        if err:
            return error_response(message=err, error_code='NO_PROFILE',
                                  status_code=status.HTTP_404_NOT_FOUND)

        holiday_id = request.data.get('holiday_id')
        if not holiday_id:
            return error_response(message='holiday_id is required')

        try:
            holiday = Holiday.objects.get(
                pk=holiday_id, category=Holiday.CATEGORY_OPTIONAL, is_active=True
            )
        except Holiday.DoesNotExist:
            return error_response(message='Optional holiday not found', error_code='NOT_FOUND',
                                  status_code=status.HTTP_404_NOT_FOUND)

        from holidays.services import select_optional_holiday
        ok, msg = select_optional_holiday(employee, holiday)
        if not ok:
            return error_response(message=msg, error_code='SELECTION_ERROR')
        return created_response(message=msg)