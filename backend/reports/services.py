import calendar
import io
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
from attendance.models import Attendance, AttendanceSettings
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

    # Excel
    wb = Workbook()
    ws = wb.active
    ws.title = 'Summary'

    # Title
    ws.merge_cells(f'A1:{get_column_letter(9)}1')
    t = ws['A1']
    t.value = f'Monthly Attendance Report — {month_name}'
    _fill(t, 'FF1565C0', bold=True)

    headers = ['Emp ID', 'Name', 'Dept', 'Present', 'Half Day', 'Leave', 'Absent', 'Pending', 'Week Off', 'Hrs', 'Attendance%']
    for col, h in enumerate(headers, 1):
        c = ws.cell(row=3, column=col, value=h)
        _fill(c, 'FF455A64', bold=True)

    for row_idx, emp in enumerate(emp_qs, 4):
        by_date = att_map.get(emp.id, {})
        counts = {s: 0 for s in STATUS_LABEL}
        total_hrs = 0.0
        for d in range(1, days_in_month + 1):
            rec = by_date.get(date(year, month, d))
            st = rec.status if rec else Attendance.STATUS_ABSENT
            counts[st] = counts.get(st, 0) + 1
            if rec and rec.working_hours:
                total_hrs += float(rec.working_hours)

        workable = days_in_month - counts[Attendance.STATUS_WEEK_OFF] - counts[Attendance.STATUS_HOLIDAY]
        numer = counts[Attendance.STATUS_PRESENT] + 0.5 * counts[Attendance.STATUS_HALF_DAY]
        pct = round(100 * numer / workable, 1) if workable > 0 else 0

        ws.cell(row=row_idx, column=1, value=emp.employee_id)
        ws.cell(row=row_idx, column=2, value=emp.user.full_name)
        ws.cell(row=row_idx, column=3, value=emp.department or '')
        ws.cell(row=row_idx, column=4, value=counts[Attendance.STATUS_PRESENT])
        ws.cell(row=row_idx, column=5, value=counts[Attendance.STATUS_HALF_DAY])
        ws.cell(row=row_idx, column=6, value=counts[Attendance.STATUS_LEAVE])
        ws.cell(row=row_idx, column=7, value=counts[Attendance.STATUS_ABSENT])
        ws.cell(row=row_idx, column=8, value=counts[Attendance.STATUS_PENDING])
        ws.cell(row=row_idx, column=9, value=counts[Attendance.STATUS_WEEK_OFF])
        ws.cell(row=row_idx, column=10, value=_fmt_working_hours(total_hrs))
        ws.cell(row=row_idx, column=11, value=f'{pct}%')

    for col, w in enumerate([10, 24, 16, 9, 9, 9, 9, 9, 9, 10, 12], 1):
        ws.column_dimensions[get_column_letter(col)].width = w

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
