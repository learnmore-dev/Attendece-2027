from django.urls import path

from .views import SocialEngageView, SocialMyTodayView

urlpatterns = [
    path('engage/', SocialEngageView.as_view(), name='social-engage'),
    path('today/', SocialMyTodayView.as_view(), name='social-my-today'),
]