from django.urls import path
from .views import (
    CheckInView, CheckOutView, TodayAttendanceView,
    AttendanceHistoryView, MonthlySummaryView
)

urlpatterns = [
    path('check-in/', CheckInView.as_view(), name='attendance-check-in'),
    path('check-out/', CheckOutView.as_view(), name='attendance-check-out'),
    path('today/', TodayAttendanceView.as_view(), name='attendance-today'),
    path('history/', AttendanceHistoryView.as_view(), name='attendance-history'),
    path('monthly-summary/', MonthlySummaryView.as_view(), name='attendance-monthly-summary'),
]
