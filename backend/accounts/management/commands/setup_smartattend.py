from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model

from leaves.models import LeaveType
from attendance.models import AttendanceSettings

User = get_user_model()


class Command(BaseCommand):
    help = 'Seed leave types, attendance settings, and default admin user.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--admin-email',
            default='admin@smartattend.local',
            help='Admin login email',
        )
        parser.add_argument(
            '--admin-password',
            default='Admin@12345',
            help='Admin password (change after first login)',
        )

    def handle(self, *args, **options):
        AttendanceSettings.get_settings()

        defaults = [
            ('WEEK_OFF', 'Week Off', True),
            ('CL', 'Casual Leave', True),
            ('LOP', 'Loss of Pay', False),
            ('OPTIONAL_HOLIDAY', 'Optional Holiday', True),
        ]
        for code, name, is_paid in defaults:
            LeaveType.objects.update_or_create(
                code=code,
                defaults={'name': name, 'is_paid': is_paid},
            )
        self.stdout.write(self.style.SUCCESS('Leave types ready.'))

        email = options['admin_email'].lower()
        password = options['admin_password']
        admin, created = User.objects.get_or_create(
            email=email,
            defaults={
                'username': email,
                'first_name': 'SmartAttend',
                'last_name': 'Admin',
                'is_staff': True,
                'is_superuser': True,
                'is_active': True,
            },
        )
        if created:
            admin.set_password(password)
            admin.save()
            self.stdout.write(self.style.SUCCESS(f'Admin created: {email}'))
        else:
            self.stdout.write(self.style.WARNING(f'Admin already exists: {email}'))

        self.stdout.write(
            self.style.NOTICE(
                'Employees use the mobile app login; admins use the same JWT login with is_staff=True.'
            )
        )