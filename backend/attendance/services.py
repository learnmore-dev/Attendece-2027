"""
Attendance calculation service.
Modular design — break-time deductions can be added here later.
"""
from django.utils import timezone
from django.db import transaction
from .models import Attendance, AttendanceCorrectionLog, AttendanceSettings


def calculate_working_hours(check_in, check_out):
    """
    Calculate working hours between check_in and check_out.
    Returns float hours or None.
    Extension point: add break deductions here in future.
    """
    if check_in and check_out:
        delta = check_out - check_in
        hours = delta.total_seconds() / 3600
        return round(hours, 2)
    return None


def determine_status(working_hours, check_in, check_out):
    """
    Determine attendance status based on working hours.
    Rules:
        check_in exists but check_out missing → PENDING
        working_hours >= full_day_min  → PRESENT
        working_hours >= half_day_min  → HALF_DAY
        working_hours < half_day_min   → LEAVE
        no check_in                    → ABSENT
    """
    if check_in and not check_out:
        return Attendance.STATUS_PENDING

    if working_hours is None:
        return Attendance.STATUS_ABSENT

    settings = AttendanceSettings.get_settings()
    if working_hours >= float(settings.full_day_min_hours):
        return Attendance.STATUS_PRESENT
    elif working_hours >= float(settings.half_day_min_hours):
        return Attendance.STATUS_HALF_DAY
    else:
        return Attendance.STATUS_LEAVE


@transaction.atomic
def process_check_in(employee, notes=''):
    """
    Create a new attendance record for today's check-in.
    Returns (attendance_record, error_message).
    """
    today = timezone.localdate()

    existing = Attendance.objects.filter(employee=employee, date=today).first()
    if existing:
        if existing.check_in:
            return None, 'Already checked in today'
        # Record exists but no check-in (manual absent, etc.) — allow
        existing.check_in = timezone.now()
        existing.status = Attendance.STATUS_PENDING
        existing.notes = notes
        existing.save()
        return existing, None

    record = Attendance.objects.create(
        employee=employee,
        date=today,
        check_in=timezone.now(),
        status=Attendance.STATUS_PENDING,
        notes=notes,
    )
    return record, None


@transaction.atomic
def process_check_out(employee, notes=''):
    """
    Update today's attendance with check-out time and recalculate status.
    Returns (attendance_record, error_message).
    """
    today = timezone.localdate()
    record = Attendance.objects.filter(employee=employee, date=today).first()

    if not record or not record.check_in:
        return None, 'No check-in found for today'
    if record.check_out:
        return None, 'Already checked out today'

    record.check_out = timezone.now()
    if notes:
        record.notes = notes

    working_hours = calculate_working_hours(record.check_in, record.check_out)
    record.working_hours = working_hours
    record.status = determine_status(working_hours, record.check_in, record.check_out)
    record.save()
    return record, None


@transaction.atomic
def admin_correct_attendance(attendance, admin_user, new_check_in=None, new_check_out=None,
                              new_status=None, reason=''):
    """
    Admin correction of attendance record.
    Logs the change and recalculates working hours and status.
    """
    log = AttendanceCorrectionLog(
        attendance=attendance,
        corrected_by=admin_user,
        old_check_in=attendance.check_in,
        old_check_out=attendance.check_out,
        old_status=attendance.status,
        reason=reason,
    )

    if new_check_in is not None:
        attendance.check_in = new_check_in
    if new_check_out is not None:
        attendance.check_out = new_check_out

    # Recalculate if both times are present
    if attendance.check_in and attendance.check_out:
        working_hours = calculate_working_hours(attendance.check_in, attendance.check_out)
        attendance.working_hours = working_hours
        if not new_status:
            attendance.status = determine_status(working_hours, attendance.check_in, attendance.check_out)

    if new_status:
        attendance.status = new_status

    attendance.is_manual = True
    attendance.save()

    log.new_check_in = attendance.check_in
    log.new_check_out = attendance.check_out
    log.new_status = attendance.status
    log.save()

    return attendance
