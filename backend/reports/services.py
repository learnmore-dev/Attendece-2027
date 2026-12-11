import calendar
import io
import re
from collections import defaultdict
from datetime import date

from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Table, TableStyle

from accounts.models import EmployeeProfile
from attendance.models import Attendance
from leaves.models import LeaveApplication


# ─── Response helpers ─────────────────────────────────────────────────────────

def _workbook_response(filename, wb):
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    response = HttpResponse(
        buf.read(),
        content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
    response['Content-Disposition'] = f'attachment; filename="{filename}"'
    return response


def _pdf_response(filename, elements):
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4))
    doc.build(elements)
    buf.seek(0)
    response = HttpResponse(buf.read(), content_type='application/pdf')
    response['Content-Disposition'] = f'attachment; filename="{filename}"'
    return response


# ─── Formatting helpers ────────────────────────────────────────────────────────

def _fmt_working_hours(hours):
    if hours is None or hours == '':
        return ''
    try:
        total_m = int(round(float(hours) * 60))
        return f'{total_m // 60}h {total_m % 60}m'
    except (TypeError, ValueError):
        return str(hours)


def _fmt_dt(dt):
    if not dt:
        return ''
    try:
        if timezone.is_aware(dt):
            dt = timezone.localtime(dt)
        return dt.strftime('%Y-%m-%d %H:%M')
    except Exception:
        return str(dt)


def _fill(cell, hex_color, bold=False, font_color='FFFFFFFF'):
    cell.fill = PatternFill('solid', fgColor=hex_color)
    cell.font = Font(bold=bold, color=font_color)
    cell.alignment = Alignment(horizontal='center', vertical='center')


STATUS_LABEL = {
    Attendance.STATUS_PRESENT: 'Present',
    Attendance.STATUS_HALF_DAY: 'Half Day',
    Attendance.STATUS_LEAVE: 'Leave',
    Attendance.STATUS_PENDING: 'Pending',
    Attendance.STATUS_ABSENT: 'Absent',
    Attendance.STATUS_WEEK_OFF: 'Week Off',
    Attendance.STATUS_HOLIDAY: 'Holiday',
}

STATUS_COLOR = {
    Attendance.STATUS_PRESENT:  'FFC6EFCE',
    Attendance.STATUS_HALF_DAY: 'FFFFE0B2',
    Attendance.STATUS_LEAVE:    'FFE1BEE7',
    Attendance.STATUS_PENDING:  'FFFFF9C4',
    Attendance.STATUS_ABSENT:   'FFF8BBD9',
    Attendance.STATUS_WEEK_OFF: 'FFBBDEFB',
    Attendance.STATUS_HOLIDAY:  'FFD1C4E9',
}

_EM_DASH = '—'


def _fmt_time_ampm(dt):
    if not dt:
        return _EM_DASH
    try:
        if timezone.is_aware(dt):
            dt = timezone.localtime(dt)
        hour = int(dt.strftime('%I'))
        return f'{hour}:{dt.strftime("%M %p")}'
    except Exception:
        return _EM_DASH


def _fmt_hours_decimal_tag(hours):
    try:
        return f'{float(hours):.1f}h'
    except (TypeError, ValueError):
        return '0.0h'


def _short_place(text, max_len=48):
    if not text:
        return ''
    flat = ' '.join(str(text).split())
    if len(flat) <= max_len:
        return flat
    return flat[: max_len - 1] + '…'


def _excel_sheet_title(emp):
    raw = f'{emp.user.full_name}-{emp.employee_id}'
    raw = re.sub(r'[:\\/?*\[\]]', ' ', raw).strip()
    return raw[:31] or f'Emp-{emp.employee_id}'[:31]


def _trainer_label(emp):
    return f'{emp.user.full_name} (@{emp.employee_id})'


def _month_leave_index(employee_ids, year, month, days_in_month):
    """employee_id -> list of LeaveApplication overlapping this month."""
    month_start = date(year, month, 1)
    month_end = date(year, month, days_in_month)
    qs = LeaveApplication.objects.filter(
        employee_id__in=employee_ids,
        start_date__lte=month_end,
        end_date__gte=month_start,
    ).exclude(status=LeaveApplication.STATUS_CANCELLED).select_related('leave_type')
    by_emp = defaultdict(list)
    for app in qs:
        by_emp[app.employee_id].append(app)
    return by_emp


def _leave_on_day(leave_apps, day):
    for app in leave_apps:
        if app.start_date <= day <= app.end_date:
            return app
    return None


def _export_day_status(rec, leave_app):
    if leave_app:
        if leave_app.status == LeaveApplication.STATUS_PENDING:
            return 'Leave (Pending)'
        return 'Leave'
    if rec:
        return STATUS_LABEL.get(rec.status, rec.status)
    return 'Absent'


def _export_count_status(rec, leave_app):
    if leave_app:
        return Attendance.STATUS_LEAVE
    if rec:
        return rec.status
    return Attendance.STATUS_ABSENT


def _status_cell_fill(status_key, display_label):
    if display_label == 'Leave (Pending)':
        return STATUS_COLOR.get(Attendance.STATUS_LEAVE, 'FFFFFFFF')
    return STATUS_COLOR.get(status_key, 'FFFFFFFF')


def _month_stats_for_employee(by_date, leave_apps, year, month, days_in_month):
    counts = {s: 0 for s in STATUS_LABEL}
    total_hrs = 0.0
    for d in range(1, days_in_month + 1):
        day = date(year, month, d)
        rec = by_date.get(day)
        leave_app = _leave_on_day(leave_apps, day)
        st = _export_count_status(rec, leave_app)
        counts[st] = counts.get(st, 0) + 1
        if rec and rec.working_hours:
            total_hrs += float(rec.working_hours)

    workable = (
        days_in_month
        - counts.get(Attendance.STATUS_WEEK_OFF, 0)
        - counts.get(Attendance.STATUS_HOLIDAY, 0)
    )
    numer = (
        counts.get(Attendance.STATUS_PRESENT, 0)
        + 0.5 * counts.get(Attendance.STATUS_HALF_DAY, 0)
    )
    pct = round(100 * numer / workable, 1) if workable > 0 else 0.0
    return counts, total_hrs, pct


def _write_monthly_summary_sheet(ws, month_name, emp_rows):
    ws.merge_cells('A1:I1')
    _fill(ws['A1'], 'FF1565C0', bold=True)
    ws['A1'].value = f'MONTHLY ATTENDANCE REPORT — {month_name}'

    ws.merge_cells('A2:I2')
    _fill(ws['A2'], 'FF212121', bold=True)
    ws['A2'].value = (
        'DASHBOARD DATA — first sheet all trainers; other sheets = daily detail per employee'
    )

    headers = ['Trainer', 'Present', 'Half Day', 'Pending', 'Leave', 'Absent', 'Week Off', 'Total Hrs', 'Attendance']
    for col, h in enumerate(headers, 1):
        _fill(ws.cell(row=4, column=col, value=h), 'FF37474F', bold=True)

    for row_idx, row in enumerate(emp_rows, 5):
        for col, val in enumerate(row, 1):
            ws.cell(row=row_idx, column=col, value=val)

    widths = [28, 10, 10, 10, 10, 10, 10, 12, 12]
    for col, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(col)].width = w


def _write_employee_detail_sheet(ws, emp, month_name, year, month, days_in_month, by_date, leave_apps):
    ws.merge_cells('A1:I1')
    _fill(ws['A1'], 'FF1565C0', bold=True)
    ws['A1'].value = f'{_trainer_label(emp)} — {month_name}'

    counts, total_hrs, pct = _month_stats_for_employee(
        by_date, leave_apps, year, month, days_in_month
    )
    mini_headers = [
        'Present', 'Half Day', 'Pending', 'Leave', 'Absent', 'Week Off', 'Total Hrs', 'Attendance',
    ]
    for col, h in enumerate(mini_headers, 1):
        c = ws.cell(row=3, column=col, value=h)
        c.font = Font(bold=True)

    mini_vals = [
        counts.get(Attendance.STATUS_PRESENT, 0),
        counts.get(Attendance.STATUS_HALF_DAY, 0),
        counts.get(Attendance.STATUS_PENDING, 0),
        counts.get(Attendance.STATUS_LEAVE, 0),
        counts.get(Attendance.STATUS_ABSENT, 0),
        counts.get(Attendance.STATUS_WEEK_OFF, 0),
        _fmt_hours_decimal_tag(total_hrs),
        f'{pct:.1f}%',
    ]
    for col, val in enumerate(mini_vals, 1):
        ws.cell(row=4, column=col, value=val)

    ws.merge_cells('A5:I5')
    ws['A5'].value = f'Standard Days in month: {days_in_month}'

    ws.merge_cells('D6:E6')
    _fill(ws['D6'], 'FF1B5E20', bold=True)
    ws['D6'].value = 'CHECK IN'
    ws.merge_cells('F6:G6')
    _fill(ws['F6'], 'FF0D47A1', bold=True)
    ws['F6'].value = 'CHECK OUT'

    detail_headers = [
        'Date', 'Day', 'Status', 'Time In', 'Place In', 'Time Out', 'Place Out', 'Hours', 'Remark',
    ]
    for col, h in enumerate(detail_headers, 1):
        _fill(ws.cell(row=7, column=col, value=h), 'FF37474F', bold=True)

    for d in range(1, days_in_month + 1):
        day = date(year, month, d)
        rec = by_date.get(day)
        leave_app = _leave_on_day(leave_apps, day)
        status_label = _export_day_status(rec, leave_app)
        st_key = _export_count_status(rec, leave_app)
        row_idx = 7 + d

        ws.cell(row=row_idx, column=1, value=str(day))
        ws.cell(row=row_idx, column=2, value=day.strftime('%a'))
        status_cell = ws.cell(row=row_idx, column=3, value=status_label)
        status_cell.fill = PatternFill(
            'solid', fgColor=_status_cell_fill(st_key, status_label)
        )

        ws.cell(row=row_idx, column=4, value=_fmt_time_ampm(rec.check_in if rec else None))
        if rec and rec.check_in:
            ws.cell(row=row_idx, column=5, value=_short_place(rec.check_in_address) or _EM_DASH)
        elif status_label == 'Absent':
            ws.cell(row=row_idx, column=5, value='No Attendance')
        else:
            ws.cell(row=row_idx, column=5, value=_EM_DASH)

        ws.cell(row=row_idx, column=6, value=_fmt_time_ampm(rec.check_out if rec else None))
        if rec and rec.check_out:
            ws.cell(
                row=row_idx, column=7,
                value=_short_place(rec.check_out_address or rec.check_in_address) or _EM_DASH,
            )
        else:
            ws.cell(row=row_idx, column=7, value=_EM_DASH)

        if rec and rec.working_hours:
            ws.cell(row=row_idx, column=8, value=_fmt_working_hours(rec.working_hours))
        else:
            ws.cell(row=row_idx, column=8, value=_EM_DASH)

        remark = _EM_DASH
        if leave_app:
            remark = leave_app.leave_type.name
            if leave_app.reason:
                remark = f'{remark}: {leave_app.reason[:80]}'
        elif rec and rec.notes:
            remark = rec.notes[:120]
        ws.cell(row=row_idx, column=9, value=remark)

    for col, w in enumerate([12, 6, 14, 11, 22, 11, 22, 10, 18], 1):
        ws.column_dimensions[get_column_letter(col)].width = w


# ─── Daily attendance report ──────────────────────────────────────────────────

def export_daily_attendance(target_date, fmt='xlsx'):
    qs = (
        Attendance.objects
        .filter(date=target_date)
        .select_related('employee__user')
        .order_by('employee__employee_id')
    )
    headers = ['Employee ID', 'Name', 'Department', 'Status', 'Check In', 'Check Out', 'Working Hours']

    if fmt == 'pdf':
        styles = getSampleStyleSheet()
        data = [headers]
        for r in qs:
            data.append([
                r.employee.employee_id,
                r.employee.user.full_name,
                r.employee.department or '',
                STATUS_LABEL.get(r.status, r.status),
                _fmt_dt(r.check_in),
                _fmt_dt(r.check_out),
                _fmt_working_hours(r.working_hours),
            ])
        table = Table(data, repeatRows=1)
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1565C0')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F5F5F5')]),
        ]))
        return _pdf_response(
            f'daily-{target_date}.pdf',
            [Paragraph(f'Daily Attendance — {target_date}', styles['Title']), table],
        )

    wb = Workbook()
    ws = wb.active
    ws.title = f'Daily {target_date}'

    # Header row
    for col, h in enumerate(headers, 1):
        c = ws.cell(row=1, column=col, value=h)
        _fill(c, 'FF1565C0', bold=True)

    for row_idx, r in enumerate(qs, 2):
        ws.cell(row=row_idx, column=1, value=r.employee.employee_id)
        ws.cell(row=row_idx, column=2, value=r.employee.user.full_name)
        ws.cell(row=row_idx, column=3, value=r.employee.department or '')
        status_cell = ws.cell(row=row_idx, column=4, value=STATUS_LABEL.get(r.status, r.status))
        status_cell.fill = PatternFill('solid', fgColor=STATUS_COLOR.get(r.status, 'FFFFFFFF'))
        ws.cell(row=row_idx, column=5, value=_fmt_dt(r.check_in))
        ws.cell(row=row_idx, column=6, value=_fmt_dt(r.check_out))
        ws.cell(row=row_idx, column=7, value=_fmt_working_hours(r.working_hours))

    for col, width in enumerate([14, 24, 18, 12, 18, 18, 14], 1):
        ws.column_dimensions[get_column_letter(col)].width = width

    return _workbook_response(f'daily-{target_date}.xlsx', wb)


# ─── Monthly attendance report ─────────────────────────────────────────────────

def export_monthly_attendance(year, month, fmt='xlsx', employee_id=None):
    days_in_month = calendar.monthrange(year, month)[1]
    month_name = date(year, month, 1).strftime('%B %Y')

    emp_qs = EmployeeProfile.objects.filter(is_active=True).select_related('user').order_by('employee_id')
    if employee_id:
        emp_qs = emp_qs.filter(pk=employee_id)

    att_qs = Attendance.objects.filter(date__year=year, date__month=month)
    if employee_id:
        att_qs = att_qs.filter(employee_id=employee_id)

    # Build attendance map: {employee_id: {date: record}}
    att_map = {}
    for rec in att_qs.select_related('employee__user'):
        att_map.setdefault(rec.employee_id, {})[rec.date] = rec

    if fmt == 'pdf':
        styles = getSampleStyleSheet()
        headers = ['Employee ID', 'Name', 'Present', 'Half Day', 'Leave', 'Absent', 'Pending', 'Week Off', 'Hours']
        data = [headers]
        for emp in emp_qs:
            by_date = att_map.get(emp.id, {})
            counts = {s: 0 for s in STATUS_LABEL}
            total_hrs = 0.0
            for d in range(1, days_in_month + 1):
                rec = by_date.get(date(year, month, d))
                st = rec.status if rec else Attendance.STATUS_ABSENT
                counts[st] = counts.get(st, 0) + 1
                if rec and rec.working_hours:
                    total_hrs += float(rec.working_hours)
            data.append([
                emp.employee_id, emp.user.full_name,
                counts[Attendance.STATUS_PRESENT],
                counts[Attendance.STATUS_HALF_DAY],
                counts[Attendance.STATUS_LEAVE],
                counts[Attendance.STATUS_ABSENT],
                counts[Attendance.STATUS_PENDING],
                counts[Attendance.STATUS_WEEK_OFF],
                _fmt_working_hours(total_hrs),
            ])
        table = Table(data, repeatRows=1)
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1565C0')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F5F5F5')]),
        ]))
        return _pdf_response(
            f'monthly-{year}-{month:02d}.pdf',
            [Paragraph(f'Monthly Attendance — {month_name}', styles['Title']), table],
        )

    # Excel — same layout as reference export (Monthly Summary + one sheet per employee)
    emp_list = list(emp_qs)
    leave_by_emp = _month_leave_index([e.id for e in emp_list], year, month, days_in_month)

    summary_rows = []
    for emp in emp_list:
        by_date = att_map.get(emp.id, {})
        counts, total_hrs, pct = _month_stats_for_employee(
            by_date, leave_by_emp.get(emp.id, []), year, month, days_in_month
        )
        summary_rows.append([
            _trainer_label(emp),
            counts.get(Attendance.STATUS_PRESENT, 0),
            counts.get(Attendance.STATUS_HALF_DAY, 0),
            counts.get(Attendance.STATUS_PENDING, 0),
            counts.get(Attendance.STATUS_LEAVE, 0),
            counts.get(Attendance.STATUS_ABSENT, 0),
            counts.get(Attendance.STATUS_WEEK_OFF, 0),
            _fmt_hours_decimal_tag(total_hrs),
            f'{pct:.1f}%',
        ])

    wb = Workbook()
    ws_summary = wb.active
    ws_summary.title = 'Monthly Summary'
    _write_monthly_summary_sheet(ws_summary, month_name, summary_rows)

    used_titles = {ws_summary.title}
    for emp in emp_list:
        title = _excel_sheet_title(emp)
        base = title
        n = 2
        while title in used_titles:
            suffix = f'-{n}'
            title = (base[: 31 - len(suffix)] + suffix) if len(base) + len(suffix) > 31 else base + suffix
            n += 1
        used_titles.add(title)
        ws_det = wb.create_sheet(title=title)
        _write_employee_detail_sheet(
            ws_det,
            emp,
            month_name,
            year,
            month,
            days_in_month,
            att_map.get(emp.id, {}),
            leave_by_emp.get(emp.id, []),
        )

    return _workbook_response(f'monthly-{year}-{month:02d}.xlsx', wb)


# ─── Pending checkouts ────────────────────────────────────────────────────────

def export_pending(fmt='xlsx'):
    qs = (
        Attendance.objects
        .filter(status=Attendance.STATUS_PENDING)
        .select_related('employee__user')
        .order_by('-date')
    )
    wb = Workbook()
    ws = wb.active
    ws.title = 'Pending Checkouts'
    headers = ['Emp ID', 'Name', 'Department', 'Date', 'Check In']
    for col, h in enumerate(headers, 1):
        _fill(ws.cell(row=1, column=col, value=h), 'FFEF6C00', bold=True)
    for row_idx, r in enumerate(qs, 2):
        ws.cell(row=row_idx, column=1, value=r.employee.employee_id)
        ws.cell(row=row_idx, column=2, value=r.employee.user.full_name)
        ws.cell(row=row_idx, column=3, value=r.employee.department or '')
        ws.cell(row=row_idx, column=4, value=str(r.date))
        ws.cell(row=row_idx, column=5, value=_fmt_dt(r.check_in))
    return _workbook_response('pending-checkouts.xlsx', wb)


# ─── Leave report ─────────────────────────────────────────────────────────────

def export_leave_report(fmt='xlsx'):
    qs = (
        LeaveApplication.objects
        .select_related('employee__user', 'leave_type')
        .order_by('-applied_on')
    )
    wb = Workbook()
    ws = wb.active
    ws.title = 'Leave Report'
    headers = ['Emp ID', 'Name', 'Leave Type', 'From', 'To', 'Days', 'Status', 'Reason', 'Applied On']
    for col, h in enumerate(headers, 1):
        _fill(ws.cell(row=1, column=col, value=h), 'FF6A1B9A', bold=True)
    for row_idx, a in enumerate(qs, 2):
        ws.cell(row=row_idx, column=1, value=a.employee.employee_id)
        ws.cell(row=row_idx, column=2, value=a.employee.user.full_name)
        ws.cell(row=row_idx, column=3, value=a.leave_type.name)
        ws.cell(row=row_idx, column=4, value=str(a.start_date))
        ws.cell(row=row_idx, column=5, value=str(a.end_date))
        ws.cell(row=row_idx, column=6, value=float(a.days))
        ws.cell(row=row_idx, column=7, value=a.status)
        ws.cell(row=row_idx, column=8, value=a.reason[:120])
        ws.cell(row=row_idx, column=9, value=_fmt_dt(a.applied_on))
    return _workbook_response('leave-report.xlsx', wb)


# ─── Department-wise report ───────────────────────────────────────────────────

def export_department_wise(target_date):
    wb = Workbook()
    ws = wb.active
    ws.title = f'Dept {target_date}'
    headers = ['Department', 'Present', 'Half Day', 'Absent', 'Pending', 'Leave', 'Week Off', 'Holiday']
    for col, h in enumerate(headers, 1):
        _fill(ws.cell(row=1, column=col, value=h), 'FF1B5E20', bold=True)

    rows = (
        Attendance.objects.filter(date=target_date)
        .values('employee__department')
        .annotate(
            present=Count('id', filter=Q(status=Attendance.STATUS_PRESENT)),
            half=Count('id', filter=Q(status=Attendance.STATUS_HALF_DAY)),
            absent=Count('id', filter=Q(status=Attendance.STATUS_ABSENT)),
            pending=Count('id', filter=Q(status=Attendance.STATUS_PENDING)),
            leave=Count('id', filter=Q(status=Attendance.STATUS_LEAVE)),
            week_off=Count('id', filter=Q(status=Attendance.STATUS_WEEK_OFF)),
            holiday=Count('id', filter=Q(status=Attendance.STATUS_HOLIDAY)),
        )
    )
    for row_idx, row in enumerate(rows, 2):
        ws.cell(row=row_idx, column=1, value=row['employee__department'] or 'Unassigned')
        ws.cell(row=row_idx, column=2, value=row['present'])
        ws.cell(row=row_idx, column=3, value=row['half'])
        ws.cell(row=row_idx, column=4, value=row['absent'])
        ws.cell(row=row_idx, column=5, value=row['pending'])
        ws.cell(row=row_idx, column=6, value=row['leave'])
        ws.cell(row=row_idx, column=7, value=row['week_off'])
        ws.cell(row=row_idx, column=8, value=row['holiday'])

    return _workbook_response(f'department-{target_date}.xlsx', wb)
