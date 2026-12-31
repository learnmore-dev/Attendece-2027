"""Password reset in the phone browser — email http link opens new/confirm password form."""

from html import escape
from urllib.parse import urlencode

from django.conf import settings
from django.http import HttpResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from .password_reset_service import reset_password_with_token


def build_reset_web_link(uid, token, email=''):
    base = (getattr(settings, 'PASSWORD_RESET_WEB_BASE', '') or '').rstrip('/')
    if not base:
        return ''
    q = urlencode({'uid': uid, 'token': token, 'email': email})
    return f'{base}/api/auth/open-reset/?{q}'


def _page(title, body_html, status=200):
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{escape(title)}</title>
  <style>
    * {{ box-sizing: border-box; }}
    body {{
      font-family: system-ui, -apple-system, sans-serif; max-width: 420px; margin: 0 auto;
      padding: 1.5rem 1rem 2rem; background: #fafafa; color: #1a1a1a;
    }}
    .card {{ background: #fff; border-radius: 12px; padding: 1.25rem; box-shadow: 0 1px 8px rgba(0,0,0,.08); }}
    h1 {{ font-size: 1.35rem; margin: 0 0 0.5rem; }}
    label {{ display: block; font-weight: 600; font-size: 0.9rem; margin: 0.75rem 0 0.35rem; }}
    input {{
      width: 100%; padding: 12px; font-size: 16px; border: 1px solid #ccc; border-radius: 10px;
    }}
    button {{
      width: 100%; margin-top: 1.25rem; padding: 14px; font-size: 1rem; font-weight: 700;
      border: 0; border-radius: 10px; background: #c62828; color: #fff;
    }}
    .email {{ color: #1565c0; font-weight: 600; margin-bottom: 0.5rem; word-break: break-all; }}
    .muted {{ color: #666; font-size: 0.92rem; line-height: 1.5; }}
    .error {{ color: #c62828; margin: 0.75rem 0 0; font-size: 0.92rem; }}
    .ok {{ color: #2e7d32; margin: 0.75rem 0 0; font-weight: 600; }}
  </style>
</head>
<body><div class="card">{body_html}</div></body></html>"""
    return HttpResponse(html, status=status, content_type='text/html; charset=utf-8')


@csrf_exempt
@require_http_methods(['GET', 'POST'])
def mobile_reset_open_view(request):
    uid = (request.GET.get('uid') or request.POST.get('uid') or '').strip()
    token = (request.GET.get('token') or request.POST.get('token') or '').strip()
    email = (request.GET.get('email') or request.POST.get('email') or '').strip()

    if not uid or not token:
        return _page(
            'SmartAttend',
            '<p class="error">Invalid reset link. Use Forgot password in the SmartAttend app again.</p>',
            status=400,
        )

    if request.method == 'POST':
        new_password = request.POST.get('new_password', '')
        confirm_password = request.POST.get('confirm_password', '')
        ok, err = reset_password_with_token(
            uid=uid,
            token=token,
            new_password=new_password,
            confirm_password=confirm_password,
        )
        if ok:
            return _page(
                'Password updated',
                '<h1>Password updated</h1>'
                '<p class="ok">You can now sign in to SmartAttend with your new password.</p>'
                '<p class="muted">Close this page and open the SmartAttend app → Login.</p>',
            )
        email_line = f'<p class="email">{escape(email)}</p>' if email else ''
        form = _reset_form(uid, token, email, error=err)
        return _page('Reset password', email_line + form)

    email_line = f'<p class="email">{escape(email)}</p>' if email else ''
    return _page(
        'Reset password',
        email_line
        + '<h1>Create new password</h1>'
        + '<p class="muted">Choose a strong password (at least 8 characters).</p>'
        + _reset_form(uid, token, email),
    )


def _reset_form(uid, token, email, error=None):
    err = f'<p class="error">{escape(error)}</p>' if error else ''
    return f"""{err}
<form method="post" action="">
  <input type="hidden" name="uid" value="{escape(uid)}" />
  <input type="hidden" name="token" value="{escape(token)}" />
  <input type="hidden" name="email" value="{escape(email)}" />
  <label for="new_password">New password</label>
  <input id="new_password" type="password" name="new_password" minlength="8" required autocomplete="new-password" />
  <label for="confirm_password">Confirm password</label>
  <input id="confirm_password" type="password" name="confirm_password" minlength="8" required autocomplete="new-password" />
  <button type="submit">Update password</button>
</form>"""