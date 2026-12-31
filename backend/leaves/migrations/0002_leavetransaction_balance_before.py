"""
Legacy DBs created before balance_before was in 0001 need ALTER TABLE.
Fresh installs already have the column from 0001 — skip ADD to avoid duplicate column.
"""

from decimal import Decimal

from django.db import migrations


def _column_names(schema_editor, table):
    with schema_editor.connection.cursor() as cursor:
        if schema_editor.connection.vendor == 'sqlite':
            cursor.execute(f'PRAGMA table_info({table})')
            return [row[1] for row in cursor.fetchall()]
    return []


def ensure_balance_before_column(apps, schema_editor):
    table = 'leaves_leavetransaction'
    if 'balance_before' in _column_names(schema_editor, table):
        return
    with schema_editor.connection.cursor() as cursor:
        cursor.execute(
            'ALTER TABLE leaves_leavetransaction '
            'ADD COLUMN balance_before decimal(5, 1) NOT NULL DEFAULT 0'
        )


def backfill_balance_before(apps, schema_editor):
    LeaveTransaction = apps.get_model('leaves', 'LeaveTransaction')
    for tx in LeaveTransaction.objects.all().iterator():
        after = tx.balance_after
        if tx.transaction_type == 'DEBIT':
            before = after + tx.amount
        else:
            before = max(Decimal('0'), after - tx.amount)
        if tx.balance_before != before:
            tx.balance_before = before
            tx.save(update_fields=['balance_before'])


class Migration(migrations.Migration):

    dependencies = [
        ('leaves', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(ensure_balance_before_column, migrations.RunPython.noop),
        migrations.RunPython(backfill_balance_before, migrations.RunPython.noop),
    ]