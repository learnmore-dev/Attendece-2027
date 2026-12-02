import io
from datetime import date

from django.db.models import Count
from django.http import HttpResponse
from openpyxl import Workbook
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph
from reportlab.lib.styles import getSampleStyleSheet

from accounts.models import EmployeeProfile
from attendance.models import Attendance
from leaves.models import LeaveApplication


def _workbook_response(filename, workbook):
    buf = io.BytesIO()
    workbook.save(buf)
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


def export_daily_attendance(target_date, fmt='xlsx'):
    qs = Attendance.objects.filter(date=target_date).select_related('employee__user')
    headers = ['Employee ID', 'Name', 'Department', 'Status', 'Check In', 'Check Out', 'Hours']

    if fmt == 'pdf':
        styles = getSampleStyleSheet()
        data = [headers]
        for r in qs:
            data.append([
                r.employee.employee_id,
                r.employee.user.full_name,
                r.employee.department,
                r.status,
                str(r.check_in or ''),
                str(r.check_out or ''),
                str(r.working_hours or ''),
            ])
        table = Table(data, repeatRows=1)
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1565C0')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        ]))
        return _pdf_response(f'daily-{target_date}.pdf', [Paragraph(f'Daily attendance {target_date}', styles['Title']), table])

    wb = Workbook()
    ws = wb.active
    ws.title = 'Daily'
    ws.append(headers)
    for r in qs:
        ws.append([
            r.employee.employee_id,
            r.employee.user.full_name,
            r.employee.department,
            r.status,
            str(r.check_in or ''),
            str(r.check_out or ''),
            float(r.working_hours or 0),
        ])
    return _workbook_response(f'daily-{target_date}.xlsx', wb)


def export_monthly_attendance(year, month, fmt='xlsx'):
    qs = Attendance.objects.filter(date__year=year, date__month=month).select_related('employee__user')
    headers = ['Employee ID', 'Name', 'Date', 'Status', 'Working Hours']
    wb = Workbook()
    ws = wb.active
    ws.append(headers)
    for r in qs.order_by('employee__employee_id', 'date'):
        ws.append([
            r.employee.employee_id,
            r.employee.user.full_name,
            str(r.date),
            r.status,
            float(r.working_hours or 0),
        ])
    return _workbook_response(f'monthly-{year}-{month:02d}.xlsx', wb)


def export_pending(fmt='xlsx'):
    qs = Attendance.objects.filter(status=Attendance.STATUS_PENDING).select_related('employee__user')
    wb = Workbook()
    ws = wb.active
    ws.append(['Employee ID', 'Name', 'Date', 'Check In'])
    for r in qs:
        ws.append([r.employee.employee_id, r.employee.user.full_name, str(r.date), str(r.check_in)])
    return _workbook_response('pending-checkouts.xlsx', wb)


def export_leave_report(fmt='xlsx'):
    qs = LeaveApplication.objects.select_related('employee__user', 'leave_type')
    wb = Workbook()
    ws = wb.active
    ws.append(['Employee', 'Type', 'From', 'To', 'Days', 'Status', 'Reason'])
    for a in qs:
        ws.append([
            a.employee.employee_id,
            a.leave_type.code,
            str(a.start_date),
            str(a.end_date),
            float(a.days),
            a.status,
            a.reason[:120],
        ])
    return _workbook_response('leave-report.xlsx', wb)


def export_department_wise(target_date):
    wb = Workbook()
    ws = wb.active
    ws.append(['Department', 'Present', 'Half Day', 'Absent', 'Pending', 'Leave'])
    rows = (
        Attendance.objects.filter(date=target_date)
        .values('employee__department')
        .annotate(
            present=Count('id', filter=models_status_filter(Attendance.STATUS_PRESENT)),
            half=Count('id', filter=models_status_filter(Attendance.STATUS_HALF_DAY)),
            absent=Count('id', filter=models_status_filter(Attendance.STATUS_ABSENT)),
            pending=Count('id', filter=models_status_filter(Attendance.STATUS_PENDING)),
            leave=Count('id', filter=models_status_filter(Attendance.STATUS_LEAVE)),
        )
    )
    for row in rows:
        ws.append([
            row['employee__department'] or 'Unassigned',
            row['present'], row['half'], row['absent'], row['pending'], row['leave'],
        ])
    return _workbook_response(f'department-{target_date}.xlsx', wb)


def models_status_filter(status):
    from django.db.models import Q
    return Q(status=status)