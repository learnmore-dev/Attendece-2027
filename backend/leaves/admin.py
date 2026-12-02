from django.contrib import admin
from .models import LeaveType, LeaveBalance, LeaveApplication, LeaveTransaction


@admin.register(LeaveType)
class LeaveTypeAdmin(admin.ModelAdmin):
    list_display = ('code', 'name', 'is_paid')


@admin.register(LeaveBalance)
class LeaveBalanceAdmin(admin.ModelAdmin):
    list_display = ('employee', 'leave_type', 'year', 'month', 'allocated', 'consumed')
    list_filter = ('year', 'leave_type')


@admin.register(LeaveApplication)
class LeaveApplicationAdmin(admin.ModelAdmin):
    list_display = ('employee', 'leave_type', 'start_date', 'end_date', 'status', 'days')
    list_filter = ('status', 'leave_type')


@admin.register(LeaveTransaction)
class LeaveTransactionAdmin(admin.ModelAdmin):
    list_display = ('employee', 'leave_type', 'transaction_type', 'amount', 'created_at')