from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction

from accounts.models import EmployeeProfile
from attendance.models import Attendance, AttendanceCorrectionLog
from holidays.models import OptionalHolidaySelection
from leaves.models import LeaveApplication, LeaveBalance, LeaveTransaction
from social.models import SocialEngagement

User = get_user_model()


class Command(BaseCommand):
    help = (
        'Delete all employees and transactional data; keep default admin '
        '(and optional holiday/leave type config).'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--admin-email',
            default='admin@smartattend.local',
            help='Admin account to keep',
        )
        parser.add_argument(
            '--confirm',
            action='store_true',
            help='Required to actually delete data',
        )

    @transaction.atomic
    def handle(self, *args, **options):
        if not options['confirm']:
            self.stdout.write(
                self.style.ERROR(
                    'Add --confirm to wipe employee data. '
                    'Example: python manage.py reset_app_data --confirm'
                )
            )
            return

        admin_email = options['admin_email'].lower().strip()
        admin = User.objects.filter(email__iexact=admin_email).first()
        if not admin:
            self.stdout.write(
                self.style.WARNING(
                    f'Admin {admin_email} not found — only staff users will be kept.'
                )
            )
        else:
            self.stdout.write(self.style.NOTICE(f'Keeping admin: {admin_email}'))

        counts = {}
        counts['leave_transactions'] = LeaveTransaction.objects.all().delete()[0]
        counts['leave_applications'] = LeaveApplication.objects.all().delete()[0]
        counts['leave_balances'] = LeaveBalance.objects.all().delete()[0]
        counts['social_engagements'] = SocialEngagement.objects.all().delete()[0]
        counts['optional_selections'] = OptionalHolidaySelection.objects.all().delete()[0]
        counts['attendance_corrections'] = AttendanceCorrectionLog.objects.all().delete()[0]
        counts['attendance'] = Attendance.objects.all().delete()[0]

        if admin:
            employees = EmployeeProfile.objects.exclude(user_id=admin.id)
        else:
            employees = EmployeeProfile.objects.all()
        emp_count = employees.count()
        counts['employees'] = employees.delete()[0]

        if admin:
            users_qs = User.objects.exclude(pk=admin.id)
        else:
            users_qs = User.objects.filter(is_staff=False)
        counts['users'] = users_qs.delete()[0]

        self.stdout.write(self.style.SUCCESS('Reset complete:'))
        for key, n in counts.items():
            self.stdout.write(f'  {key}: {n} removed')
        self.stdout.write(
            self.style.SUCCESS(
                f'Employees removed: {emp_count}. Re-create users from admin → Employees.'
            )
        )