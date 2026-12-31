"""Password reset email — http bridge link opens the mobile app (Gmail-friendly)."""

import logging
import threading

from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)


def _smtp_configured():
    return bool(settings.EMAIL_HOST_USER and settings.EMAIL_HOST_PASSWORD)


def build_app_reset_link(uid, token, email=''):
    from urllib.parse import quote

    scheme = getattr(settings, 'PASSWORD_RESET_APP_SCHEME', 'smartattend')
    q = f'uid={quote(uid, safe="")}&token={quote(token, safe="")}'
    if email:
        q += f'&email={quote(email, safe="")}'
    return f'{scheme}://reset-password?{q}'


build_reset_link = build_app_reset_link


def send_password_reset_email(user, uid, token):
    """Queue reset email. Returns True when SMTP is configured."""
    if not _smtp_configured():
        logger.warning('Password reset email skipped: configure EMAIL_HOST_* in .env')
        return False

    to_email = (user.email or '').strip()
    if not to_email:
        return False

    from .mobile_reset_page import build_reset_web_link

    name = user.get_full_name() or to_email
    reset_link = build_reset_web_link(uid, token, to_email)
    if not reset_link:
        logger.error(
            'PASSWORD_RESET_WEB_BASE is not set — cannot send mobile reset link. '
            'Set e.g. http://YOUR_PUBLIC_IP:18000 in server .env'
        )
        return False

    subject = '[SmartAttend] Reset your password'
    body = (
        f'Hi {name},\n\n'
        f'We received a request to reset your SmartAttend password.\n\n'
        f'On your phone, tap this link to choose a new password:\n'
        f'{reset_link}\n\n'
        f'You will be asked for new password and confirm password.\n'
        f'Then sign in to the SmartAttend app.\n\n'
        f'This link is for one-time use.\n'
        f'Do not share this link. If you did not request a reset, ignore this email.\n\n'
        f'— Learnmore Technologies / SmartAttend'
    )

    def _task():
        try:
            send_mail(
                subject,
                body,
                settings.DEFAULT_FROM_EMAIL,
                [to_email],
                fail_silently=False,
            )
        except Exception:
            logger.exception('Password reset email failed for %s', to_email)

    threading.Thread(target=_task, daemon=True).start()
    return True