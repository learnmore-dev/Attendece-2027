"""Human-readable why Present / Half day / Leave (IST hour rules)."""
from .models import Attendance, AttendanceSettings


def format_duration_label(hours):
    if hours is None:
        return '—'
    try:
        total_m = int(round(float(hours) * 60))
        h, m = divmod(total_m, 60)
        return f'{h:02d}h:{m:02d}min'
    except (TypeError, ValueError):
        return str(hours)


def explain_attendance_status(record, settings=None):
    if not record:
        return ''
    settings = settings or AttendanceSettings.get_settings()
    half = float(settings.half_day_min_hours)
    full = float(settings.full_day_min_hours)
    st = record.status
    wh = float(record.working_hours) if record.working_hours is not None else None
    dur = format_duration_label(wh)

    if st == Attendance.STATUS_PENDING:
        return (
            'You checked in but have not checked out yet. '
            'After checkout, status will be Present / Half day / Leave based on hours.'
        )

    if st == Attendance.STATUS_ABSENT:
        return 'No check-in was recorded for this day.'

    if st == Attendance.STATUS_WEEK_OFF:
        return 'This day is counted as Week off.'

    if st == Attendance.STATUS_HOLIDAY:
        return 'This day is a company holiday.'

    if st == Attendance.STATUS_PRESENT and wh is not None:
        return (
            f'You worked {dur} (full day needs ≥{full:g}h). '
            f'Marked Present.'
        )

    if st == Attendance.STATUS_HALF_DAY and wh is not None:
        return (
            f'You logged out before completing {full:g} hours '
            f'(you worked {dur}). '
            f'Between {half:g}h and {full:g}h is Half day — that is why this date is Half day.'
        )

    if st == Attendance.STATUS_LEAVE:
        if wh is not None and wh < half:
            return (
                f'You logged out before {half:g} hours of work '
                f'(you worked {dur}). '
                f'Under {half:g}h is marked Leave — that is why this date is Leave.'
            )
        if record.is_manual and record.notes:
            return record.notes
        return (
            'This day is marked Leave '
            '(approved leave or admin entry — see Leave section if applicable).'
        )

    return record.get_status_display() or ''