from django.urls import path

from .admin_views import AdminSocialDailyReportView

urlpatterns = [
    path('daily/', AdminSocialDailyReportView.as_view(), name='admin-social-daily'),
]