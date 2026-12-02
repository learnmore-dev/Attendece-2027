from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static

from attendance.admin_views import AdminDashboardView

urlpatterns = [
    path('django-admin/', admin.site.urls),
    path('api/auth/', include('accounts.urls')),
    path('api/attendance/', include('attendance.urls')),
    path('api/leaves/', include('leaves.urls')),
    path('api/admin/dashboard/', AdminDashboardView.as_view(), name='admin-dashboard'),
    path('api/admin/', include('accounts.admin_urls')),
    path('api/admin/attendance/', include('attendance.admin_urls')),
    path('api/admin/leaves/', include('leaves.admin_urls')),
    path('api/admin/holidays/', include('holidays.admin_urls')),
    path('api/admin/reports/', include('reports.urls')),
]

urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
