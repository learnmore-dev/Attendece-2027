from django.contrib import admin

from .models import SocialEngagement


@admin.register(SocialEngagement)
class SocialEngagementAdmin(admin.ModelAdmin):
    list_display = ('engagement_date', 'employee', 'platform_id', 'created_at')
    list_filter = ('engagement_date', 'platform_id')
    search_fields = ('employee__employee_id', 'employee__user__email')