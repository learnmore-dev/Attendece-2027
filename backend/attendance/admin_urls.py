from django.urls import path
from .admin_views import (
    AdminAttendanceListView,
    AdminAttendanceDetailView,
    AdminAttendanceMonthlyExportView,
    AdminResolvePendingView,
    AdminPendingListView,
    AdminCorrectionLogView,
)

urlpatterns = [
    path('export/monthly/', AdminAttendanceMonthlyExportView.as_view(), name='admin-attendance-export-monthly'),
    path('pending/', AdminPendingListView.as_view(), name='admin-pending-list'),
    path('correction-log/', AdminCorrectionLogView.as_view(), name='admin-correction-log'),
    path('', AdminAttendanceListView.as_view(), name='admin-attendance-list'),
    path('<int:pk>/resolve-pending/', AdminResolvePendingView.as_view(), name='admin-resolve-pending'),
    path('<int:pk>/', AdminAttendanceDetailView.as_view(), name='admin-attendance-detail'),
]
