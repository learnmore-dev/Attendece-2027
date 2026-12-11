from datetime import date

from django.db import transaction

from .calendar_data import (
    HOLIDAYS_2026_MANDATORY,
    HOLIDAYS_2026_OPTIONAL,
    HOLIDAYS_2027_MANDATORY,
    HOLIDAYS_2027_OPTIONAL,
    OPTIONAL_ENTITLEMENT_PER_YEAR,
)

YEAR_CALENDARS = {
    2026: (HOLIDAYS_2026_MANDATORY, HOLIDAYS_2026_OPTIONAL),
    2027: (HOLIDAYS_2027_MANDATORY, HOLIDAYS_2027_OPTIONAL),
}
from .models import Holiday
from .services import apply_mandatory_holiday_to_all


def _parse(d):
    y, m, day = map(int, d.split('-'))
    return date(y, m, day)


def _upsert_year(mandatory_rows, optional_rows, *, year_label, apply_mandatory_attendance):
    for d_str, name in mandatory_rows:
        d = _parse(d_str)
        holiday, _ = Holiday.objects.update_or_create(
            date=d,
            defaults={
                'name': name,
                'category': Holiday.CATEGORY_MANDATORY,
                'leave_type': None,
                'optional_entitlement': 0,
                'description': f'Learnmore {year_label} mandatory holiday',
                'is_active': True,
                'applicable_to_intern': True,
                'applicable_to_full_time': True,
            },
        )
        if apply_mandatory_attendance:
            apply_mandatory_holiday_to_all(holiday)

    for d_str, name in optional_rows:
        d = _parse(d_str)
        Holiday.objects.update_or_create(
            date=d,
            defaults={
                'name': name,
                'category': Holiday.CATEGORY_OPTIONAL,
                'leave_type': None,
                'optional_entitlement': OPTIONAL_ENTITLEMENT_PER_YEAR,
                'description': 'Optional festival — pick any 5/year, max 2 per quarter',
                'is_active': True,
                'applicable_to_intern': True,
                'applicable_to_full_time': True,
            },
        )


@transaction.atomic
def seed_learnmore_holidays(*, years=None, apply_mandatory_attendance=False):
    """Upsert mandatory + optional holidays from company calendar."""
    years = years or sorted(YEAR_CALENDARS.keys())
    totals = {'mandatory': 0, 'optional': 0, 'years': []}
    for y in years:
        rows = YEAR_CALENDARS.get(y)
        if not rows:
            continue
        mand, opt = rows
        _upsert_year(mand, opt, year_label=y, apply_mandatory_attendance=apply_mandatory_attendance)
        totals['mandatory'] += len(mand)
        totals['optional'] += len(opt)
        totals['years'].append(y)
    totals['optional_entitlement'] = OPTIONAL_ENTITLEMENT_PER_YEAR
    return totals


@transaction.atomic
def seed_learnmore_holidays_2027(*, apply_mandatory_attendance=False):
    """Backward compatible wrapper."""
    return seed_learnmore_holidays(years=[2027], apply_mandatory_attendance=apply_mandatory_attendance)