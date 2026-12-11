"""
Balance summary — simple wrapper.
All logic is in services.py → get_leave_summary().
"""
from .services import get_leave_summary


def leave_summary_for_employee(employee, year=None, month=None):
    return get_leave_summary(employee, year, month)
