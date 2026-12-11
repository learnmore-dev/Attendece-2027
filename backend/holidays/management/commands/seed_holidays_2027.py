from django.core.management.base import BaseCommand

from holidays.seed import seed_learnmore_holidays


class Command(BaseCommand):
    help = 'Load Learnmore 2026 & 2027 mandatory & optional holidays from company calendar.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--apply-attendance',
            action='store_true',
            help='Mark mandatory holidays on all employees attendance (use carefully).',
        )

    def handle(self, *args, **options):
        stats = seed_learnmore_holidays(apply_mandatory_attendance=options['apply_attendance'])
        self.stdout.write(
            self.style.SUCCESS(
                f'Updated {stats["mandatory"]} mandatory + {stats["optional"]} optional '
                f'holidays for years {stats["years"]} (pick any {stats["optional_entitlement"]}/year).'
            )
        )