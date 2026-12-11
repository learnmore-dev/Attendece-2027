"""
Which leave types an employee can apply for (mobile + employee API).
"""
from accounts.models import EmployeeProfile
from .models import LeaveType


def _employment_applicability_filter(employee):
    """Filter kwargs for intern vs full-time visibility."""
    if employee.employment_type == EmployeeProfile.INTERN:
        return {'applicable_to_intern': True}
    return {'applicable_to_full_time': True}


def get_applicable_leave_types(employee):
    """Active types the employee may apply for (includes LOP when enabled by admin)."""
    return LeaveType.objects.filter(
        is_active=True,
        employee_can_apply=True,
        **_employment_applicability_filter(employee),
    ).order_by('code')


def employee_can_apply_leave_type(employee, leave_type):
    if not leave_type.is_active or not leave_type.employee_can_apply:
        return False
    if employee.employment_type == EmployeeProfile.INTERN:
        return leave_type.applicable_to_intern
    return leave_type.applicable_to_full_time