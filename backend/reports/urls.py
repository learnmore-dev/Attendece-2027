from django.urls import path
from .views import AdminReportsView

urlpatterns = [
    path('export/', AdminReportsView.as_view(), name='admin-reports-export'),
]