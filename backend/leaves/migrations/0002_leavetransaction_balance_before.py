"""DB drift fix: SQLite table missing balance_before (0001 state already includes it)."""

from decimal import Decimal

from django.db import migrations


def backfill_balance_before(apps, schema_editor):
    LeaveTransaction = apps.get_model('leaves', 'LeaveTransaction')
    for tx in LeaveTransaction.objects.all().iterator():
        after = tx.balance_after
        if tx.transaction_type == 'DEBIT':
            before = after + tx.amount
        else:
            before = max(Decimal('0'), after - tx.amount)
        tx.balance_before = before
        tx.save(update_fields=['balance_before'])


class Migration(migrations.Migration):

    dependencies = [
        ('leaves', '0001_initial'),
    ]

    operations = [
        migrations.RunSQL(
            sql=(
                'ALTER TABLE leaves_leavetransaction '
                'ADD COLUMN balance_before decimal(5, 1) NOT NULL DEFAULT 0'
            ),
            reverse_sql=migrations.RunSQL.noop,
        ),
        migrations.RunPython(backfill_balance_before, migrations.RunPython.noop),
    ]