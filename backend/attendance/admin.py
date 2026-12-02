from django.contrib import admin
from .models import Attendance, AttendanceCorrectionLog, AttendanceSettings


@admin.register(AttendanceSettings)
class AttendanceSettingsAdmin(admin.ModelAdmin):
    list_display = ['half_day_min_hours', 'full_day_min_hours', 'grace_period_mins']


@admin.register(Attendance)
class AttendanceAdmin(admin.ModelAdmin):
    list_display = ['get_employee_id', 'get_employee_name', 'date', 'check_in', 'check_out',
                    'working_hours', 'status', 'is_manual']
    list_filter = ['status', 'date', 'is_manual']
    search_fields = ['employee__employee_id', 'employee__user__first_name', 'employee__user__email']
    ordering = ['-date']
    date_hierarchy = 'date'

    def get_employee_id(self, obj):
        return obj.employee.employee_id
    get_employee_id.short_description = 'Emp ID'

    def get_employee_name(self, obj):
        return obj.employee.user.full_name
    get_employee_name.short_description = 'Name'


@admin.register(AttendanceCorrectionLog)
class CorrectionLogAdmin(admin.ModelAdmin):
    list_display = ['attendance', 'corrected_by', 'old_status', 'new_status', 'corrected_at']
    ordering = ['-corrected_at']
