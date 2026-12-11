from django.core.management.base import BaseCommand

from attendance.models import Attendance
from attendance.services import recalculate_attendance_record


class Command(BaseCommand):
    help = 'Recalculate working hours and auto status (Present / Half day / Leave) from check-in/out.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--force',
            action='store_true',
            help='Also overwrite manual records',
        )

    def handle(self, *args, **options):
        force = options['force']
        qs = Attendance.objects.filter(check_in__isnull=False, check_out__isnull=False)
        updated = 0
        for record in qs.iterator():
            _, changed = recalculate_attendance_record(record, force_status=force)
            if changed:
                updated += 1
        self.stdout.write(self.style.SUCCESS(f'Recalculated {updated} of {qs.count()} records.'))