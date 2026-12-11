"""
Holiday Services
================
- Mandatory holiday: admin creates → auto-applies to ALL employees attendance
- Optional holiday: employee picks from list → leave application flow handles balance
"""
from django.db import transaction
from django.utils import timezone

from accounts.models import EmployeeProfile
from attendance.models import Attendance
from .models import Holiday, OptionalHolidaySelection


@transaction.atomic
def apply_mandatory_holiday_to_all(holiday):
    """
    When admin creates/activates a mandatory holiday,
    mark attendance as HOLIDAY for all active employees on that date.
    """
    if holiday.category != Holiday.CATEGORY_MANDATORY:
        return

    employees = EmployeeProfile.objects.filter(is_active=True)
    for emp in employees:
        record, _ = Attendance.objects.get_or_create(
            employee=emp,
            date=holiday.date,
            defaults={
                'status': Attendance.STATUS_HOLIDAY,
                'notes': holiday.name,
            },
        )
        # Only update if employee hasn't checked in (don't override real attendance)
        if not record.check_in:
            record.status = Attendance.STATUS_HOLIDAY
            record.notes = holiday.name
            record.save()

    # Also update all employees' mandatory holiday balance
    from leaves.services import ensure_holiday_balance
    for emp in employees:
        ensure_holiday_balance(emp, holiday.date.year)


@transaction.atomic
def remove_mandatory_holiday_from_all(holiday):
    """
    When admin deletes/deactivates a mandatory holiday,
    revert attendance back to ABSENT for employees who had no real check-in.
    """
    if holiday.category != Holiday.CATEGORY_MANDATORY:
        return

    Attendance.objects.filter(
        date=holiday.date,
        status=Attendance.STATUS_HOLIDAY,
        check_in__isnull=True,
    ).update(status=Attendance.STATUS_ABSENT, notes='')

    # Recalculate mandatory holiday balance for all employees
    from leaves.services import ensure_holiday_balance
    employees = EmployeeProfile.objects.filter(is_active=True)
    for emp in employees:
        ensure_holiday_balance(emp, holiday.date.year)
