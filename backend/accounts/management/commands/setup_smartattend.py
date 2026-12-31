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

        seeds = [
            dict(
                code='WEEK_OFF',
                name='Week Off',
                is_paid=True,
                employee_can_apply=True,
                applicable_to_intern=True,
                applicable_to_full_time=True,
            ),
            dict(
                code='CL',
                name='Casual Leave',
                is_paid=True,
                employee_can_apply=True,
                applicable_to_intern=False,
                applicable_to_full_time=True,
            ),
            dict(
                code='MANDATORY_HOLIDAY',
                name='Mandatory Holiday',
                is_paid=True,
                employee_can_apply=True,
                applicable_to_intern=True,
                applicable_to_full_time=True,
            ),
            dict(
                code='OPTIONAL_HOLIDAY',
                name='Optional Holiday',
                is_paid=True,
                employee_can_apply=True,
                applicable_to_intern=True,
                applicable_to_full_time=True,
            ),
            dict(
                code='PAID',
                name='Paid Leave',
                is_paid=True,
                employee_can_apply=False,
                applicable_to_intern=True,
                applicable_to_full_time=True,
            ),
            dict(
                code='LOP',
                name='Loss of Pay',
                is_paid=False,
                employee_can_apply=True,
                applicable_to_intern=True,
                applicable_to_full_time=True,
            ),
        ]
        for row in seeds:
            code = row.pop('code')
            LeaveType.objects.update_or_create(code=code, defaults=row)
        self.stdout.write(self.style.SUCCESS('Leave types ready (admin can add/edit in dashboard).'))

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

        try:
            from holidays.seed import seed_learnmore_holidays

            stats = seed_learnmore_holidays(apply_mandatory_attendance=False)
            self.stdout.write(
                self.style.SUCCESS(
                    f'Holidays {stats["years"]}: {stats["mandatory"]} mandatory, {stats["optional"]} optional '
                    f'(pick any {stats["optional_entitlement"]}/year, max 2/quarter).'
                )
            )
        except Exception as exc:
            self.stdout.write(
                self.style.WARNING(
                    f'Holiday seed skipped (API will still start): {exc}'
                )
            )

        self.stdout.write(
            self.style.NOTICE(
                'Interns: Week Off + Paid Leave only (no CL). Full-time: types enabled in admin.'
            )
        )