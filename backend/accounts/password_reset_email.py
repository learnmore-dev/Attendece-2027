"""Password reset email for mobile app deep link."""

import logging
import threading
from urllib.parse import quote

from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)


def _smtp_configured():
    return bool(settings.EMAIL_HOST_USER and settings.EMAIL_HOST_PASSWORD)


def build_reset_link(uid, token, email=''):
    scheme = getattr(settings, 'PASSWORD_RESET_APP_SCHEME', 'smartattend')
    q = f'uid={quote(uid, safe="")}&token={quote(token, safe="")}'
    if email:
        q += f'&email={quote(email, safe="")}'
    return f'{scheme}://reset-password?{q}'


def send_password_reset_email(user, uid, token):
    """Send reset instructions (async). Returns True if send queued and SMTP configured."""
    if not _smtp_configured():
        logger.warning('Password reset email skipped: configure EMAIL_HOST_* in .env')
        return False

    to_email = (user.email or '').strip()
    if not to_email:
        return False

    name = user.get_full_name() or to_email
    link = build_reset_link(uid, token, to_email)
    subject = '[SmartAttend] Reset your password'
    body = (
        f'Hi {name},\n\n'
        f'We received a request to reset your SmartAttend password.\n\n'
        f'On your phone (with SmartAttend installed), tap or copy this link:\n{link}\n\n'
        f'If the link does not open the app:\n'
        f'1. Open SmartAttend → Login → "Set password from email"\n'
        f'2. Enter these values from this email:\n'
        f'   UID: {uid}\n'
        f'   Token: {token}\n'
        f'3. Choose your new password and save.\n\n'
        f'Links only work on the phone with the SmartAttend app installed '
        f'(not on laptop/desktop Gmail).\n\n'
        f'If you did not request this, ignore this email.\n\n'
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