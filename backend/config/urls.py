from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from django.http import JsonResponse

from attendance.admin_views import AdminDashboardView


def api_health(_request):
    return JsonResponse({'ok': True, 'service': 'smartattend-api'})


urlpatterns = [
    path('api/health/', api_health),
    path('django-admin/', admin.site.urls),
    path('api/auth/', include('accounts.urls')),
    path('api/attendance/', include('attendance.urls')),
    path('api/leaves/', include('leaves.urls')),
    path('api/social/', include('social.urls')),
    path('api/admin/dashboard/', AdminDashboardView.as_view(), name='admin-dashboard'),
    path('api/admin/attendance/', include('attendance.admin_urls')),
    path('api/admin/leaves/', include('leaves.admin_urls')),
    path('api/admin/holidays/', include('holidays.admin_urls')),
    path('api/admin/reports/', include('reports.urls')),
    path('api/admin/social/', include('social.admin_urls')),
    path('api/admin/', include('accounts.admin_urls')),
]

urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
