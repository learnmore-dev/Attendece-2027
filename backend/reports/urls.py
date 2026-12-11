from django.urls import path

from attendance.admin_views import AdminAttendanceMonthlyExportView

# Monthly attendance Excel (alias; same handler as /api/admin/attendance/export/monthly/)
urlpatterns = [
    path('export/', AdminAttendanceMonthlyExportView.as_view(), name='admin-reports-export'),
]