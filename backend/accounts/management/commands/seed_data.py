"""
Management command: seed initial data
Run: python manage.py seed_data
"""
from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from django.db import transaction

User = get_user_model()


class Command(BaseCommand):
    help = 'Seed initial data: admin user, leave types, attendance settings'

    @transaction.atomic
    def handle(self, *args, **options):
        self.stdout.write('=== SmartAttend Seed Data ===\n')

        # 1. Admin user
        self._create_admin()

        # 2. Leave types
        self._create_leave_types()

        # 3. Attendance settings
        self._create_attendance_settings()

        self.stdout.write(self.style.SUCCESS('\n✅ Seed data complete!'))
        self.stdout.write('\nDefault admin credentials:')
        self.stdout.write('  Email   : admin@smartattend.com')
        self.stdout.write('  Password: Admin@123\n')

    def _create_admin(self):
        email = 'admin@smartattend.com'
        if User.objects.filter(email=email).exists():
            self.stdout.write(f'  [SKIP] Admin already exists: {email}')
            return
        User.objects.create_superuser(
            email=email,
            password='Admin@123',
            first_name='Super',
            last_name='Admin',
        )
        self.stdout.write(self.style.SUCCESS(f'  [OK] Admin created: {email}'))

    def _create_leave_types(self):
        from leaves.models import LeaveType

        leave_types = [
            {
                'code': 'CL',
                'name': 'Casual Leave',
                'is_paid': True,
                'employee_can_apply': True,
                'description': '1 per month, carry forward if unused',
            },
            {
                'code': 'WEEK_OFF',
                'name': 'Week Off',
                'is_paid': True,
                'employee_can_apply': True,
                'description': '4 per month, max 52 per year',
            },
            {
                'code': 'MANDATORY_HOLIDAY',
                'name': 'Mandatory Holiday',
                'is_paid': True,
                'employee_can_apply': True,
                'description': 'Company-declared mandatory holidays (5/year)',
            },
            {
                'code': 'OPTIONAL_HOLIDAY',
                'name': 'Optional Holiday',
                'is_paid': True,
                'employee_can_apply': True,
                'description': 'Pick from optional holiday list (5/year)',
            },
            {
                'code': 'LOP',
                'name': 'Loss of Pay',
                'is_paid': False,
                'employee_can_apply': False,
                'description': 'Unpaid leave — applied by admin when CL exhausted',
            },
        ]

        for lt_data in leave_types:
            lt, created = LeaveType.objects.get_or_create(
                code=lt_data['code'],
                defaults=lt_data,
            )
            status = '[OK]  ' if created else '[SKIP]'
            self.stdout.write(f'  {status} Leave type: {lt.name} ({lt.code})')

    def _create_attendance_settings(self):
        from attendance.models import AttendanceSettings
        settings = AttendanceSettings.get_settings()
        self.stdout.write(
            f'  [OK]  Attendance settings: Full={settings.full_day_min_hours}h, Half={settings.half_day_min_hours}h'
        )
