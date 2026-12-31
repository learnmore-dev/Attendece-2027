from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from .mobile_reset_page import mobile_reset_open_view
from .views import (
    LoginView, LogoutView, ProfileView, ChangePasswordView,
    ForgotPasswordView, ResetPasswordView,
)

urlpatterns = [
    path('login/', LoginView.as_view(), name='auth-login'),
    path('refresh/', TokenRefreshView.as_view(), name='auth-refresh'),
    path('logout/', LogoutView.as_view(), name='auth-logout'),
    path('profile/', ProfileView.as_view(), name='auth-profile'),
    path('change-password/', ChangePasswordView.as_view(), name='auth-change-password'),
    path('forgot-password/', ForgotPasswordView.as_view(), name='auth-forgot-password'),
    path('reset-password/', ResetPasswordView.as_view(), name='auth-reset-password'),
    path('open-reset/', mobile_reset_open_view, name='auth-mobile-reset-open'),
]
