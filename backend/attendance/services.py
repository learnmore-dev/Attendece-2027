"""
Attendance calculation service.
Modular design — break-time deductions can be added here later.
"""
import threading

from django.utils import timezone

# Project TIME_ZONE is Asia/Kolkata (settings.py). localdate()/now() use IST.
from django.db import transaction
from .geocode import reverse_geocode
from .models import Attendance, AttendanceCorrectionLog, AttendanceSettings


def _coord_fallback(latitude, longitude):
    try:
        return f'{float(latitude):.6f}, {float(longitude):.6f}'
    except (TypeError, ValueError):
        return ''


def _resolve_address(latitude, longitude, client_address=''):
    """Fast path only — no HTTP during check-in (hotspot timeout fix)."""
    if client_address and str(client_address).strip():
        return str(client_address).strip()[:500]
    if latitude is not None and longitude is not None:
        return _coord_fallback(latitude, longitude)
    return ''


def _enrich_address_async(attendance_id, field):
    """Background Nominatim — updates address after save if still coord-only."""

    def worker():
        try:
            record = Attendance.objects.filter(pk=attendance_id).first()
            if not record:
                return
            if field == 'in':
                lat, lng, current = (
                    record.check_in_latitude,
                    record.check_in_longitude,
                    record.check_in_address or '',
                )
                addr_field = 'check_in_address'
            else:
                lat, lng, current = (
                    record.check_out_latitude,
                    record.check_out_longitude,
                    record.check_out_address or '',
                )
                addr_field = 'check_out_address'
            if lat is None or lng is None:
                return
            if current and _coord_fallback(lat, lng) != current.strip():
                return
            resolved = reverse_geocode(lat, lng, timeout=8)
            if not resolved or resolved == _coord_fallback(lat, lng):
                return
            Attendance.objects.filter(pk=attendance_id).update(**{addr_field: resolved[:500]})
        except Exception:
            pass

    threading.Thread(target=worker, daemon=True).start()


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
def process_check_in(
    employee,
    notes='',
    latitude=None,
    longitude=None,
    accuracy_m=None,
    location_address='',
):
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
        if latitude is not None and longitude is not None:
            existing.check_in_latitude = latitude
            existing.check_in_longitude = longitude
            existing.check_in_accuracy_m = accuracy_m
            existing.check_in_address = _resolve_address(
                latitude, longitude, location_address
            )
        existing.save()
        if latitude is not None and not (location_address and str(location_address).strip()):
            _enrich_address_async(existing.id, 'in')
        return existing, None

    addr = _resolve_address(latitude, longitude, location_address) if latitude is not None else ''
    record = Attendance.objects.create(
        employee=employee,
        date=today,
        check_in=timezone.now(),
        check_in_latitude=latitude,
        check_in_longitude=longitude,
        check_in_accuracy_m=accuracy_m,
        check_in_address=addr,
        status=Attendance.STATUS_PENDING,
        notes=notes,
    )
    if latitude is not None and not (location_address and str(location_address).strip()):
        _enrich_address_async(record.id, 'in')
    return record, None


def recalculate_attendance_record(record, *, force_status=False):
    """Recompute working_hours and status from check-in/out."""
    if not (record.check_in and record.check_out):
        return record, False
    wh = calculate_working_hours(record.check_in, record.check_out)
    new_status = determine_status(wh, record.check_in, record.check_out)
    old_wh = float(record.working_hours) if record.working_hours is not None else None
    will_set_status = force_status or not record.is_manual
    changed = old_wh != wh or (will_set_status and record.status != new_status)
    record.working_hours = wh
    if will_set_status:
        record.status = new_status
    record.save(update_fields=['working_hours', 'status', 'updated_at'])
    return record, changed


@transaction.atomic
def process_check_out(
    employee,
    notes='',
    latitude=None,
    longitude=None,
    accuracy_m=None,
    location_address='',
):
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
    if latitude is not None and longitude is not None:
        record.check_out_latitude = latitude
        record.check_out_longitude = longitude
        record.check_out_accuracy_m = accuracy_m
        record.check_out_address = _resolve_address(
            latitude, longitude, location_address
        )

    working_hours = calculate_working_hours(record.check_in, record.check_out)
    record.working_hours = working_hours
    record.status = determine_status(working_hours, record.check_in, record.check_out)
    record.save()
    if latitude is not None and not (location_address and str(location_address).strip()):
        _enrich_address_async(record.id, 'out')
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
