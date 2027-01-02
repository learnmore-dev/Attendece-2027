from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models


class UserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError('Email is required')
        email = self.normalize_email(email)
        extra_fields.setdefault('username', email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('username', email)
        return self.create_user(email, password, **extra_fields)


class User(AbstractUser):
    email = models.EmailField(unique=True)
    username = models.CharField(max_length=150, blank=True)

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['first_name', 'last_name']

    objects = UserManager()

    class Meta:
        verbose_name = 'User'
        verbose_name_plural = 'Users'

    def __str__(self):
        return f"{self.get_full_name()} <{self.email}>"

    @property
    def full_name(self):
        return self.get_full_name() or self.email


class EmployeeProfile(models.Model):
    ID_PREFIX = 'LMT'

    FULL_TIME = 'FULL_TIME'
    INTERN = 'INTERN'
    EMPLOYMENT_CHOICES = [
        (FULL_TIME, 'Full time'),
        (INTERN, 'Intern'),
    ]

    user = models.OneToOneField(
        User, on_delete=models.CASCADE, related_name='employee_profile'
    )
    employment_type = models.CharField(
        max_length=20, choices=EMPLOYMENT_CHOICES, default=FULL_TIME, db_index=True
    )
    employee_id = models.CharField(max_length=20, unique=True, db_index=True)
    mobile = models.CharField(max_length=15, unique=True, null=True, blank=True)
    department = models.CharField(max_length=100, blank=True)
    designation = models.CharField(max_length=100, blank=True)
    joining_date = models.DateField(null=True, blank=True)
    profile_photo = models.ImageField(
        upload_to='profile_photos/', null=True, blank=True
    )
    is_active = models.BooleanField(default=True)
    work_from_home = models.BooleanField(
        default=False,
        help_text='If enabled, employee may sign in and mark attendance from any location.',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Employee Profile'
        verbose_name_plural = 'Employee Profiles'
        ordering = ['employee_id']

    def __str__(self):
        return f"{self.employee_id} - {self.user.full_name}"

    @staticmethod
    def parse_employee_id_number(employee_id):
        if not employee_id:
            return 0
        raw = str(employee_id).strip().upper()
        for prefix in ('LMT', 'EMP'):
            if raw.startswith(prefix) and len(raw) > len(prefix):
                try:
                    return int(raw[len(prefix) :])
                except ValueError:
                    return 0
        return 0

    @classmethod
    def generate_employee_id(cls):
        max_num = 0
        for eid in cls.objects.values_list('employee_id', flat=True):
            max_num = max(max_num, cls.parse_employee_id_number(eid))
        return f'{cls.ID_PREFIX}{str(max_num + 1).zfill(3)}'
