from django.urls import path
from .views import (
    AttendanceSettingsView,
    CheckInView,
    CheckOutView,
    TodayAttendanceView,
    AttendanceHistoryView,
    MonthlySummaryView,
)

urlpatterns = [
    path('check-in/', CheckInView.as_view(), name='attendance-check-in'),
    path('check-out/', CheckOutView.as_view(), name='attendance-check-out'),
    path('today/', TodayAttendanceView.as_view(), name='attendance-today'),
    path('history/', AttendanceHistoryView.as_view(), name='attendance-history'),
    path('monthly-summary/', MonthlySummaryView.as_view(), name='attendance-monthly-summary'),
    path('settings/', AttendanceSettingsView.as_view(), name='attendance-settings'),
]
