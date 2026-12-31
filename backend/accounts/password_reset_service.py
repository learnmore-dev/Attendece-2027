"""Shared password reset validation (API + email web form)."""

from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode

from .serializers import ResetPasswordSerializer

User = get_user_model()


def reset_password_with_token(*, uid, token, new_password, confirm_password):
    """
    Returns (True, None) on success or (False, user_message).
    """
    serializer = ResetPasswordSerializer(
        data={
            'uid': uid,
            'token': token,
            'new_password': new_password,
            'confirm_password': confirm_password,
        }
    )
    if not serializer.is_valid():
        errors = serializer.errors
        for field in ('new_password', 'confirm_password', 'non_field_errors'):
            if field in errors:
                val = errors[field]
                if isinstance(val, list) and val:
                    return False, str(val[0])
                return False, str(val)
        return False, 'Please check your password and try again.'

    try:
        user_pk = force_str(urlsafe_base64_decode(serializer.validated_data['uid']))
        user = User.objects.get(pk=user_pk)
    except (User.DoesNotExist, ValueError, TypeError, OverflowError):
        return False, 'This reset link is invalid. Request a new one from the app.'

    token_val = serializer.validated_data['token']
    if not default_token_generator.check_token(user, token_val):
        return False, 'This reset link has expired. Request a new one from the app.'

    user.set_password(serializer.validated_data['new_password'])
    if user.username != user.email:
        user.username = user.email
    user.save()
    return True, None