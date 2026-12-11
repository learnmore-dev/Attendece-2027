from django.urls import path
from .admin_views import (
    AdminLeaveListView, AdminLeaveDetailView,
    AdminLeaveBalancesView,
    AdminLeaveTypeListView, AdminLeaveTypeDetailView,
)

urlpatterns = [
    path('', AdminLeaveListView.as_view(), name='admin-leave-list'),
    path('<int:pk>/', AdminLeaveDetailView.as_view(), name='admin-leave-detail'),
    path('balances/', AdminLeaveBalancesView.as_view(), name='admin-leave-balances'),
    path('types/', AdminLeaveTypeListView.as_view(), name='admin-leave-type-list'),
    path('types/<int:pk>/', AdminLeaveTypeDetailView.as_view(), name='admin-leave-type-detail'),
]
