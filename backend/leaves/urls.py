from django.urls import path
from .views import (
    LeaveTypesView, LeaveSummaryView, LeaveApplyView,
    MyLeavesView, HolidayListView,
)

urlpatterns = [
    path('types/', LeaveTypesView.as_view(), name='leave-types'),
    path('summary/', LeaveSummaryView.as_view(), name='leave-summary'),
    path('apply/', LeaveApplyView.as_view(), name='leave-apply'),
    path('my-leaves/', MyLeavesView.as_view(), name='my-leaves'),
    path('holidays/', HolidayListView.as_view(), name='holiday-list'),
]
