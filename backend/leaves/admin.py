from django.contrib import admin
from .models import LeaveType, LeaveBalance, LeaveApplication, LeaveTransaction


@admin.register(LeaveType)
class LeaveTypeAdmin(admin.ModelAdmin):
    list_display = ['code', 'name', 'is_paid', 'is_active', 'employee_can_apply']
    list_filter = ['is_active', 'is_paid']
    search_fields = ['name', 'code']


@admin.register(LeaveBalance)
class LeaveBalanceAdmin(admin.ModelAdmin):
    list_display = ['get_emp', 'get_type', 'year', 'allocated', 'consumed', 'get_balance']
    list_filter = ['leave_type', 'year']
    search_fields = ['employee__employee_id', 'employee__user__email']

    def get_emp(self, obj): return obj.employee.employee_id
    get_emp.short_description = 'Emp ID'

    def get_type(self, obj): return obj.leave_type.code
    get_type.short_description = 'Type'

    def get_balance(self, obj): return obj.balance
    get_balance.short_description = 'Balance'


@admin.register(LeaveApplication)
class LeaveApplicationAdmin(admin.ModelAdmin):
    list_display = ['get_emp', 'get_type', 'start_date', 'end_date', 'days', 'status', 'applied_on']
    list_filter = ['status', 'leave_type', 'start_date']
    search_fields = ['employee__employee_id', 'employee__user__email']
    ordering = ['-applied_on']

    def get_emp(self, obj): return obj.employee.employee_id
    get_emp.short_description = 'Emp ID'

    def get_type(self, obj): return obj.leave_type.code
    get_type.short_description = 'Type'


@admin.register(LeaveTransaction)
class LeaveTransactionAdmin(admin.ModelAdmin):
    list_display = ['get_emp', 'get_type', 'transaction_type', 'amount', 'balance_after', 'created_at']
    list_filter = ['transaction_type', 'leave_type']
    ordering = ['-created_at']

    def get_emp(self, obj): return obj.employee.employee_id
    get_emp.short_description = 'Emp ID'

    def get_type(self, obj): return obj.leave_type.code
    get_type.short_description = 'Type'
