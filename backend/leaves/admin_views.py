from django.shortcuts import get_object_or_404
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated

from accounts.models import EmployeeProfile
from accounts.permissions import IsAdminUser
from utils.response import success_response, created_response, error_response
from utils.pagination import StandardPagination
from .models import LeaveApplication, LeaveBalance
from .serializers import (
    LeaveApplicationSerializer,
    AdminLeaveActionSerializer,
    LeaveBalanceSerializer,
)
from .services import approve_leave, reject_leave, cancel_leave, apply_leave


class AdminLeaveListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        qs = LeaveApplication.objects.select_related(
            'employee__user', 'leave_type'
        ).order_by('-applied_on')

        status_filter = request.query_params.get('status', '').upper()
        if status_filter:
            qs = qs.filter(status=status_filter)

        employee_id = request.query_params.get('employee', '')
        if employee_id:
            qs = qs.filter(employee_id=employee_id)

        paginator = StandardPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = LeaveApplicationSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    def post(self, request):
        """Admin manual leave entry."""
        employee_id = request.data.get('employee_id')
        leave_type_id = request.data.get('leave_type_id')
        start_date = request.data.get('start_date')
        end_date = request.data.get('end_date', start_date)
        reason = request.data.get('reason', 'Admin entry')

        employee = get_object_or_404(EmployeeProfile, pk=employee_id)
        application, err = apply_leave(employee, leave_type_id, start_date, end_date, reason)
        if err:
            return error_response(message=err)
        return created_response(data=LeaveApplicationSerializer(application).data)


class AdminLeaveDetailView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request, pk):
        app = get_object_or_404(
            LeaveApplication.objects.select_related('employee__user', 'leave_type'), pk=pk
        )
        return success_response(data=LeaveApplicationSerializer(app).data)

    def post(self, request, pk):
        """Approve or reject."""
        app = get_object_or_404(LeaveApplication, pk=pk)
        serializer = AdminLeaveActionSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(details=serializer.errors)
        action = serializer.validated_data['action']
        comment = serializer.validated_data.get('admin_comment', '')
        if action == 'approve':
            ok, msg = approve_leave(app, request.user, comment)
        else:
            ok, msg = reject_leave(app, request.user, comment)
        if not ok:
            return error_response(message=msg)
        app.refresh_from_db()
        return success_response(data=LeaveApplicationSerializer(app).data, message=msg)

    def delete(self, request, pk):
        app = get_object_or_404(LeaveApplication, pk=pk)
        comment = request.data.get('admin_comment', 'Cancelled by admin')
        ok, msg = cancel_leave(app, request.user, comment)
        if not ok:
            return error_response(message=msg)
        return success_response(message=msg)


class AdminLeaveBalancesView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        employee_id = request.query_params.get('employee_id')
        if not employee_id:
            return error_response(message='employee_id required')
        qs = LeaveBalance.objects.filter(employee_id=employee_id).select_related('leave_type')
        return success_response(data=LeaveBalanceSerializer(qs, many=True).data)

    def patch(self, request):
        balance_id = request.data.get('id')
        allocated = request.data.get('allocated')
        bal = get_object_or_404(LeaveBalance, pk=balance_id)
        if allocated is not None:
            bal.allocated = allocated
            bal.save()
        return success_response(data=LeaveBalanceSerializer(bal).data, message='Balance updated')