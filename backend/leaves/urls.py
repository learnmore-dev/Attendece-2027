from django.urls import path
from .views import (
    LeaveTypesView,
    LeaveApplyView,
    MyLeavesView,
    LeaveBalanceView,
    HolidayListView,
    SelectOptionalHolidayView,
)

urlpatterns = [
    path('types/', LeaveTypesView.as_view(), name='leave-types'),
    path('apply/', LeaveApplyView.as_view(), name='leave-apply'),
    path('my-leaves/', MyLeavesView.as_view(), name='my-leaves'),
    path('balance/', LeaveBalanceView.as_view(), name='leave-balance'),
    path('holidays/', HolidayListView.as_view(), name='employee-holidays'),
    path('holidays/select/', SelectOptionalHolidayView.as_view(), name='select-optional-holiday'),
]