"""
Simple eligibility helpers.
All employees (full-time & intern) get the same leave types in this system.
"""
from .models import LeaveType

APPLY_LEAVE_CODES = ('CL', 'WEEK_OFF', 'MANDATORY_HOLIDAY', 'OPTIONAL_HOLIDAY')


def get_applicable_leave_types(employee):
    """Return leave types employee can apply for."""
    return LeaveType.objects.filter(
        is_active=True,
        employee_can_apply=True,
        code__in=APPLY_LEAVE_CODES,
    ).order_by('code')
