from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated

from accounts.models import EmployeeProfile
from accounts.permissions import IsAdminUser
from utils.response import success_response, created_response, error_response
from utils.pagination import StandardPagination
from .models import LeaveApplication, LeaveBalance, LeaveType
from .serializers import (
    LeaveApplicationSerializer, AdminLeaveActionSerializer,
    AdminLeaveBalanceAdjustSerializer,
    LeaveBalanceSerializer, AdminLeaveTypeSerializer, LeaveTypeSerializer,
)
from .services import (
    approve_leave, reject_leave, cancel_leave, apply_leave, get_leave_summary,
    admin_set_leave_balance,
)


class AdminLeaveListView(APIView):
    """List all leave applications with filters."""
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        qs = LeaveApplication.objects.select_related(
            'employee__user', 'leave_type', 'holiday'
        ).order_by('-applied_on')

        status_filter = request.query_params.get('status', '').upper()
        if status_filter:
            qs = qs.filter(status=status_filter)

        employee_pk = request.query_params.get('employee', '')
        if employee_pk:
            qs = qs.filter(employee__id=employee_pk)

        leave_type = request.query_params.get('leave_type', '').upper()
        if leave_type:
            qs = qs.filter(leave_type__code=leave_type)

        year = request.query_params.get('year', '')
        if year:
            qs = qs.filter(start_date__year=year)

        month = request.query_params.get('month', '')
        if month and year:
            qs = qs.filter(start_date__month=month)

        paginator = StandardPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(LeaveApplicationSerializer(page, many=True).data)

    def post(self, request):
        """Admin creates leave directly (auto-approved)."""
        employee_pk = request.data.get('employee_id')
        if not employee_pk:
            return error_response(message='employee_id is required')

        employee = get_object_or_404(EmployeeProfile, pk=employee_pk)

        from .serializers import LeaveApplySerializer
        serializer = LeaveApplySerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)

        d = serializer.validated_data
        application, err = apply_leave(
            employee=employee,
            leave_type_id=d['leave_type_id'],
            start_date=d['start_date'],
            end_date=d['end_date'],
            reason=d['reason'],
            holiday_id=d.get('holiday_id'),
            admin_override=True,
        )
        if err:
            return error_response(message=err)

        # Auto approve
        ok, msg = approve_leave(application, request.user, 'Admin direct entry')
        if not ok:
            return error_response(message=msg)
        application.refresh_from_db()
        return created_response(
            data=LeaveApplicationSerializer(application).data,
            message='Leave recorded and approved'
        )


class AdminLeaveDetailView(APIView):
    """Approve / Reject / Cancel a single leave application."""
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request, pk):
        app = get_object_or_404(
            LeaveApplication.objects.select_related('employee__user', 'leave_type', 'holiday'),
            pk=pk
        )
        return success_response(data=LeaveApplicationSerializer(app).data)

    def post(self, request, pk):
        """POST body: {"action": "approve" | "reject", "admin_comment": "..."}"""
        app = get_object_or_404(LeaveApplication, pk=pk)
        serializer = AdminLeaveActionSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)

        action = serializer.validated_data['action']
        comment = serializer.validated_data.get('admin_comment', '')

        if action == 'approve':
            ok, msg = approve_leave(app, request.user, comment)
        else:
            ok, msg = reject_leave(app, request.user, comment)

        if not ok:
            return error_response(message=msg, error_code='ACTION_FAILED')

        app.refresh_from_db()
        return success_response(data=LeaveApplicationSerializer(app).data, message=msg)

    def delete(self, request, pk):
        """Cancel a leave."""
        app = get_object_or_404(LeaveApplication, pk=pk)
        comment = request.data.get('admin_comment', 'Cancelled by admin')
        ok, msg = cancel_leave(app, request.user, comment)
        if not ok:
            return error_response(message=msg)
        return success_response(message=msg)


class AdminLeaveBalancesView(APIView):
    """View and edit leave balances."""
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        today = timezone.localdate()
        try:
            year = int(request.query_params.get('year', today.year))
            month = int(request.query_params.get('month', today.month))
        except (TypeError, ValueError):
            return error_response(message='Invalid year or month')

        employee_pk = request.query_params.get('employee_id', '').strip()
        if employee_pk:
            emp = get_object_or_404(EmployeeProfile, pk=employee_pk)
            summary = get_leave_summary(emp, year, month)
            return success_response(data={
                'employee_id': emp.id,
                'employee_code': emp.employee_id,
                'employee_name': emp.user.full_name,
                'summary': summary,
            })

        # All employees
        employees = EmployeeProfile.objects.filter(is_active=True).select_related('user').order_by('employee_id')
        rows = []
        for emp in employees:
            summary = get_leave_summary(emp, year, month)
            rows.append({
                'employee_id': emp.id,
                'employee_code': emp.employee_id,
                'employee_name': emp.user.full_name,
                'department': emp.department or '',
                'summary': summary,
            })
        return success_response(data={'year': year, 'month': month, 'employees': rows})

    def patch(self, request):
        """Adjust allocated and/or consumed for an employee (admin correction)."""
        serializer = AdminLeaveBalanceAdjustSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)

        d = serializer.validated_data
        emp = get_object_or_404(EmployeeProfile, pk=d['employee_id'])
        today = timezone.localdate()
        month = int(request.query_params.get('month', today.month))

        balance, err = admin_set_leave_balance(
            emp,
            d['leave_type_code'],
            d['year'],
            allocated=d.get('allocated'),
            consumed=d.get('consumed'),
            available=d.get('available'),
        )
        if err:
            return error_response(message=err)

        summary = get_leave_summary(emp, d['year'], month)
        return success_response(
            data={
                'balance': LeaveBalanceSerializer(balance).data,
                'summary': summary,
            },
            message='Balance updated',
        )


class AdminLeaveTypeListView(APIView):
    """Manage leave types."""
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        qs = LeaveType.objects.all().order_by('code')
        return success_response(data=AdminLeaveTypeSerializer(qs, many=True).data)

    def post(self, request):
        serializer = AdminLeaveTypeSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)
        lt = serializer.save()
        return created_response(data=AdminLeaveTypeSerializer(lt).data, message='Leave type created')


class AdminLeaveTypeDetailView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def patch(self, request, pk):
        lt = get_object_or_404(LeaveType, pk=pk)
        serializer = AdminLeaveTypeSerializer(lt, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)
        lt = serializer.save()
        return success_response(data=AdminLeaveTypeSerializer(lt).data, message='Updated')

    def delete(self, request, pk):
        lt = get_object_or_404(LeaveType, pk=pk)
        if lt.applications.exists():
            lt.is_active = False
            lt.save(update_fields=['is_active'])
            return success_response(message='Leave type deactivated (has history)')
        lt.delete()
        return success_response(message='Leave type deleted')
