from django.contrib import admin
from .models import Holiday, OptionalHolidaySelection


@admin.register(Holiday)
class HolidayAdmin(admin.ModelAdmin):
    list_display = ['date', 'name', 'category', 'is_active']
    list_filter = ['category', 'is_active']
    search_fields = ['name']
    ordering = ['date']


@admin.register(OptionalHolidaySelection)
class OptionalHolidaySelectionAdmin(admin.ModelAdmin):
    list_display = ['get_emp', 'get_holiday', 'get_date', 'selected_at']
    search_fields = ['employee__employee_id']
    ordering = ['-selected_at']

    def get_emp(self, obj): return obj.employee.employee_id
    get_emp.short_description = 'Emp ID'

    def get_holiday(self, obj): return obj.holiday.name if obj.holiday_id else '—'
    get_holiday.short_description = 'Holiday'

    def get_date(self, obj): return obj.holiday.date if obj.holiday_id else '—'
    get_date.short_description = 'Date'
