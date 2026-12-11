"""Leave email notifications (SMTP via Django settings / backend/.env)."""

import logging
import threading

from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)


def _smtp_configured():
    return bool(settings.EMAIL_HOST_USER and settings.EMAIL_HOST_PASSWORD)


def _load_application(application_id):
    from .models import LeaveApplication

    return LeaveApplication.objects.select_related(
        'employee__user', 'leave_type', 'holiday', 'reviewed_by'
    ).get(pk=application_id)


def _application_lines(app):
    emp = app.employee
    name = emp.user.full_name
    code = emp.employee_id
    lt = app.leave_type.name if app.leave_type_id else 'Leave'
    dates = app.start_date if app.start_date == app.end_date else f'{app.start_date} to {app.end_date}'
    if app.holiday_id:
        dates = f'{app.holiday.date} ({app.holiday.name})'
    return name, code, lt, dates


def _send_async(subject, message, recipient_list):
    if not recipient_list:
        return

    def _task():
        try:
            send_mail(
                subject,
                message,
                settings.DEFAULT_FROM_EMAIL,
                recipient_list,
                fail_silently=False,
            )
        except Exception:
            logger.exception('Leave email failed: %s → %s', subject, recipient_list)

    threading.Thread(target=_task, daemon=True).start()


def send_leave_applied_admin_email(application):
    """Notify admin when employee applies for leave."""
    if not getattr(settings, 'LEAVE_APPLY_NOTIFY_ADMIN_EMAIL', True):
        return
    if not _smtp_configured():
        logger.warning('Leave apply email skipped: set EMAIL_HOST_USER and EMAIL_HOST_PASSWORD in .env')
        return

    admin_email = (getattr(settings, 'LEAVE_ADMIN_EMAIL', '') or '').strip()
    if not admin_email:
        logger.warning('Leave apply email skipped: LEAVE_ADMIN_EMAIL not set')
        return

    app_id = application.pk if hasattr(application, 'pk') else application
    try:
        app = _load_application(app_id)
    except Exception:
        logger.exception('Could not load leave application %s for admin email', app_id)
        return

    name, code, lt, dates = _application_lines(app)
    subject = f'[SmartAttend] New leave request — {name} ({code})'
    body = (
        f'Employee: {name} ({code})\n'
        f'Leave type: {lt}\n'
        f'Dates: {dates}\n'
        f'Days: {app.days}\n'
        f'Reason: {app.reason or "—"}\n'
        f'Status: Pending approval\n\n'
        f'Open admin dashboard → Leave → Requests to approve or reject.'
    )
    _send_async(subject, body, [admin_email])


def send_leave_approved_email(application):
    """Notify employee when leave is approved."""
    if not getattr(settings, 'LEAVE_APPROVAL_NOTIFY_EMAIL', True):
        return
    if not _smtp_configured():
        logger.warning('Leave approval email skipped: set EMAIL_HOST_USER and EMAIL_HOST_PASSWORD in .env')
        return

    app_id = application.pk if hasattr(application, 'pk') else application
    try:
        app = _load_application(app_id)
    except Exception:
        logger.exception('Could not load leave application %s for approval email', app_id)
        return

    to_email = (app.employee.user.email or '').strip()
    if not to_email:
        logger.warning('Leave approval email skipped: no employee email for %s', app.employee.employee_id)
        return

    name, code, lt, dates = _application_lines(app)
    reviewer = ''
    if app.reviewed_by_id:
        reviewer = app.reviewed_by.get_full_name() or app.reviewed_by.email
    subject = f'[SmartAttend] Leave approved — {lt}'
    body = (
        f'Hi {name},\n\n'
        f'Your leave request has been approved.\n\n'
        f'Leave type: {lt}\n'
        f'Dates: {dates}\n'
        f'Days: {app.days}\n'
    )
    if app.admin_comment:
        body += f'Admin note: {app.admin_comment}\n'
    if reviewer:
        body += f'Reviewed by: {reviewer}\n'
    body += '\n— SmartAttend / Learnmore Technologies'
    _send_async(subject, body, [to_email])