from django.urls import path
from .admin_views import (
    EmployeeListCreateView, EmployeeDetailView,
    EmployeeReactivateView, DepartmentListView
)

urlpatterns = [
    path('employees/', EmployeeListCreateView.as_view(), name='admin-employee-list'),
    path('employees/<int:pk>/', EmployeeDetailView.as_view(), name='admin-employee-detail'),
    path('employees/<int:pk>/reactivate/', EmployeeReactivateView.as_view(), name='admin-employee-reactivate'),
    path('departments/', DepartmentListView.as_view(), name='admin-departments'),
]
