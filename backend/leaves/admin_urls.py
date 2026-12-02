from django.urls import path
from .admin_views import (
    AdminLeaveListCreateView,
    AdminLeaveDetailView,
    AdminLeaveBalancesView,
)

urlpatterns = [
    path('balances/', AdminLeaveBalancesView.as_view(), name='admin-leave-balances'),
    path('', AdminLeaveListCreateView.as_view(), name='admin-leave-list'),
    path('<int:pk>/', AdminLeaveDetailView.as_view(), name='admin-leave-detail'),
]