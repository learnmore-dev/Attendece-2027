from django.db import transaction

from accounts.models import EmployeeProfile
from attendance.models import Attendance
from .models import Holiday, OptionalHolidaySelection


def optional_entitlement_for_year(year):
    holiday = Holiday.objects.filter(
        category=Holiday.CATEGORY_OPTIONAL,
        date__year=year,
        is_active=True,
    ).first()
    return holiday.optional_entitlement if holiday else 2


@transaction.atomic
def apply_mandatory_holiday_to_all(holiday):
    """Mark company-wide mandatory holiday on all active employees."""
    if holiday.category != Holiday.CATEGORY_MANDATORY:
        return
    employees = EmployeeProfile.objects.filter(is_active=True)
    for emp in employees:
        record, _ = Attendance.objects.get_or_create(
            employee=emp,
            date=holiday.date,
            defaults={'status': Attendance.STATUS_HOLIDAY, 'notes': holiday.name},
        )
        if not record.check_in:
            record.status = Attendance.STATUS_HOLIDAY
            record.notes = holiday.name
            record.save()


@transaction.atomic
def select_optional_holiday(employee, holiday):
    if holiday.category != Holiday.CATEGORY_OPTIONAL:
        return False, 'Not an optional holiday.'
    year = holiday.date.year
    entitlement = optional_entitlement_for_year(year)
    count = OptionalHolidaySelection.objects.filter(
        employee=employee,
        holiday__date__year=year,
    ).count()
    if count >= entitlement:
        return False, f'Maximum {entitlement} optional holidays per year already selected.'

    if OptionalHolidaySelection.objects.filter(employee=employee, holiday=holiday).exists():
        return False, 'Holiday already selected'

    OptionalHolidaySelection.objects.create(employee=employee, holiday=holiday)
    record, _ = Attendance.objects.get_or_create(
        employee=employee,
        date=holiday.date,
        defaults={'status': Attendance.STATUS_HOLIDAY, 'notes': holiday.name},
    )
    if not record.check_in:
        record.status = Attendance.STATUS_HOLIDAY
        record.notes = holiday.name
        record.save()
    return True, 'Optional holiday selected'