from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError

from .models import EmployeeProfile
from .serializers import (
    LoginSerializer, EmployeeProfileSerializer,
    ProfileUpdateSerializer, ChangePasswordSerializer,
    ForgotPasswordSerializer, ResetPasswordSerializer,
)
from utils.response import success_response, error_response
from .password_reset_email import send_password_reset_email

User = get_user_model()


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Invalid credentials',
                error_code='INVALID_CREDENTIALS',
                details=serializer.errors,
                status_code=status.HTTP_401_UNAUTHORIZED
            )
        user = serializer.validated_data['user']
        refresh = RefreshToken.for_user(user)

        profile_data = None
        try:
            profile = user.employee_profile
            profile_data = EmployeeProfileSerializer(profile, context={'request': request}).data
        except EmployeeProfile.DoesNotExist:
            pass

        return success_response(data={
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': {
                'id': user.id,
                'email': user.email,
                'full_name': user.full_name,
                'first_name': user.first_name,
                'last_name': user.last_name,
                'is_staff': user.is_staff,
                'is_superuser': user.is_superuser,
                'profile': profile_data,
            }
        }, message='Login successful')


class LogoutView(APIView):
    """Accepts refresh in body only — access token may already be expired."""
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if not refresh_token:
            return success_response(message='Logged out successfully')
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
        except TokenError:
            pass
        return success_response(message='Logged out successfully')


class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            profile = request.user.employee_profile
            serializer = EmployeeProfileSerializer(profile, context={'request': request})
            return success_response(data=serializer.data)
        except EmployeeProfile.DoesNotExist:
            # Admin without employee profile
            return success_response(data={
                'id': request.user.id,
                'email': request.user.email,
                'full_name': request.user.full_name,
                'is_staff': request.user.is_staff,
            })

    def patch(self, request):
        try:
            profile = request.user.employee_profile
        except EmployeeProfile.DoesNotExist:
            return error_response(message='Employee profile not found', error_code='NOT_FOUND',
                                  status_code=status.HTTP_404_NOT_FOUND)

        serializer = ProfileUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)
        updated = serializer.update(profile, serializer.validated_data)
        return success_response(
            data=EmployeeProfileSerializer(updated, context={'request': request}).data,
            message='Profile updated successfully'
        )


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)

        user = request.user
        if not user.check_password(serializer.validated_data['old_password']):
            return error_response(message='Old password is incorrect', error_code='WRONG_PASSWORD')

        user.set_password(serializer.validated_data['new_password'])
        user.save()
        return success_response(message='Password changed successfully')


class ForgotPasswordView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)

        email = serializer.validated_data['email'].lower().strip()
        user = User.objects.filter(email=email).first()
        if not user:
            return success_response(
                message='If an account exists for this email, reset instructions were sent.',
            )

        if user.username != email:
            user.username = email
            user.save(update_fields=['username'])

        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        emailed = send_password_reset_email(user, uid, token)

        data_payload = {}
        # Dev / Expo: auto-open reset screen when email not configured
        if settings.DEBUG or not emailed:
            data_payload['reset'] = {
                'uid': uid,
                'token': token,
            }

        if emailed:
            msg = (
                'Password reset link aapke email par bhej diya gaya. '
                'Link kholo → app mein naya password set karein.'
            )
        elif settings.DEBUG:
            msg = 'Dev mode: email skip — ab seedha naya password set karein.'
        else:
            msg = (
                'Email server configure nahi hai — admin se SMTP .env set karwayein, '
                'ya DEBUG mode par dev reset token use karein.'
            )

        return success_response(data=data_payload, message=msg)


class ResetPasswordView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)

        try:
            uid = force_str(urlsafe_base64_decode(serializer.validated_data['uid']))
            user = User.objects.get(pk=uid)
        except (User.DoesNotExist, ValueError, TypeError, OverflowError):
            return error_response(message='Invalid reset link', error_code='INVALID_UID')

        token = serializer.validated_data['token']
        if not default_token_generator.check_token(user, token):
            return error_response(message='Invalid or expired token', error_code='INVALID_TOKEN')

        user.set_password(serializer.validated_data['new_password'])
        if user.username != user.email:
            user.username = user.email
        user.save()
        return success_response(message='Password reset successfully')
