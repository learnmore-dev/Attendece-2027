from django.urls import path
from .admin_views import AdminHolidayListCreateView, AdminHolidayDetailView

urlpatterns = [
    path('', AdminHolidayListCreateView.as_view(), name='admin-holiday-list'),
    path('<int:pk>/', AdminHolidayDetailView.as_view(), name='admin-holiday-detail'),
]