from pathlib import Path
from datetime import timedelta
from decouple import config

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = config('SECRET_KEY', default='django-insecure-change-me')
DEBUG = config('DEBUG', default=True, cast=bool)
_hosts = [h.strip() for h in config('ALLOWED_HOSTS', default='localhost,127.0.0.1').split(',') if h.strip()]
# Dev: phone hotspot / Wi‑Fi — PC IP may change each session
ALLOWED_HOSTS = ['*'] if DEBUG else _hosts

DJANGO_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
]

THIRD_PARTY_APPS = [
    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'corsheaders',
    'django_filters',
]

LOCAL_APPS = [
    'accounts',
    'attendance',
    'leaves',
    'holidays',
    'reports',
    'social',
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

_sqlite_path = config('SQLITE_PATH', default='')
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': Path(_sqlite_path) if _sqlite_path else BASE_DIR / 'db.sqlite3',
        # To switch to PostgreSQL, change ENGINE and add NAME/USER/PASSWORD/HOST/PORT
    }
}

AUTH_USER_MODEL = 'accounts.User'

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'Asia/Kolkata'
USE_I18N = True
USE_TZ = True

STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'

MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# ─── REST Framework ───────────────────────────────────────────────────────────
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_PAGINATION_CLASS': 'utils.pagination.StandardPagination',
    'PAGE_SIZE': 20,
    'DEFAULT_FILTER_BACKENDS': [
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ],
    'EXCEPTION_HANDLER': 'utils.exceptions.custom_exception_handler',
    'DEFAULT_RENDERER_CLASSES': [
        'rest_framework.renderers.JSONRenderer',
    ],
}

# ─── SimpleJWT ────────────────────────────────────────────────────────────────
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=60),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'UPDATE_LAST_LOGIN': True,
    'ALGORITHM': 'HS256',
    'SIGNING_KEY': SECRET_KEY,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
}

# ─── CORS ─────────────────────────────────────────────────────────────────────
CORS_ALLOWED_ORIGINS = config(
    'CORS_ALLOWED_ORIGINS',
    default='http://localhost:5173,http://localhost:3000'
).split(',')

CORS_ALLOW_ALL_ORIGINS = config(
    'CORS_ALLOW_ALL_ORIGINS',
    default=DEBUG,
    cast=bool,
)
CORS_ALLOW_CREDENTIALS = True

# ─── Email (Gmail SMTP — set EMAIL_HOST_* in backend/.env) ─────────────────────
EMAIL_BACKEND = config(
    'EMAIL_BACKEND', default='django.core.mail.backends.smtp.EmailBackend'
)
EMAIL_HOST = config('EMAIL_HOST', default='smtp.gmail.com')
EMAIL_PORT = config('EMAIL_PORT', default=587, cast=int)
EMAIL_USE_TLS = config('EMAIL_USE_TLS', default=True, cast=bool)
EMAIL_USE_SSL = config('EMAIL_USE_SSL', default=False, cast=bool)
EMAIL_HOST_USER = config('EMAIL_HOST_USER', default='')
EMAIL_HOST_PASSWORD = config('EMAIL_HOST_PASSWORD', default='')
DEFAULT_FROM_EMAIL = config(
    'DEFAULT_FROM_EMAIL',
    default=EMAIL_HOST_USER or 'SmartAttend <noreply@localhost>',
)
SERVER_EMAIL = DEFAULT_FROM_EMAIL
LEAVE_APPROVAL_NOTIFY_EMAIL = config(
    'LEAVE_APPROVAL_NOTIFY_EMAIL', default='True', cast=bool
)
LEAVE_APPLY_NOTIFY_ADMIN_EMAIL = config(
    'LEAVE_APPLY_NOTIFY_ADMIN_EMAIL', default='True', cast=bool
)
LEAVE_ADMIN_EMAIL = config(
    'LEAVE_ADMIN_EMAIL', default=EMAIL_HOST_USER or 'learnmore2016015@gmail.com'
)
PASSWORD_RESET_APP_SCHEME = config('PASSWORD_RESET_APP_SCHEME', default='smartattend')
# Public API base for clickable http reset links in email (e.g. http://3.110.237.56:18000)
PASSWORD_RESET_WEB_BASE = config('PASSWORD_RESET_WEB_BASE', default='').rstrip('/')

# Leave balances & mobile holiday pickers use calendar year (today.year).
# While testing in 2026, keep next year off so 2026/2027 counts don't mix.
# Set True before Jan if you want employees to see next year's list early.
LEAVE_INCLUDE_NEXT_CALENDAR_YEAR = config(
    'LEAVE_INCLUDE_NEXT_CALENDAR_YEAR', default=False, cast=bool
)

# Office geofence (metres). Login + check-in/out need GPS; must be within radius unless WFH (admin).
# Set OFFICE_GEOFENCE_ENFORCE=False in .env only to disable temporarily on a dev PC.
OFFICE_GEOFENCE_ENFORCE = config('OFFICE_GEOFENCE_ENFORCE', default=True, cast=bool)
OFFICE_GEOFENCE_RADIUS_M = config('OFFICE_GEOFENCE_RADIUS_M', default=100, cast=int)
OFFICE_LOCATIONS = [
    {'name': 'Office 1', 'latitude': 13.021606, 'longitude': 77.651380},
    {'name': 'Office 2', 'latitude': 12.916644, 'longitude': 77.616528},
]

CORS_ALLOW_HEADERS = [
    'accept',
    'accept-encoding',
    'authorization',
    'content-type',
    'dnt',
    'origin',
    'user-agent',
    'x-csrftoken',
    'x-requested-with',
]
