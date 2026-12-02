from django.contrib import admin
from .models import Holiday, OptionalHolidaySelection


@admin.register(Holiday)
class HolidayAdmin(admin.ModelAdmin):
    list_display = ('date', 'name', 'category', 'is_active')
    list_filter = ('category', 'is_active')


@admin.register(OptionalHolidaySelection)
class OptionalHolidaySelectionAdmin(admin.ModelAdmin):
    list_display = ('employee', 'holiday', 'selected_at')