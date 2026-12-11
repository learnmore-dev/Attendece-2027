from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('leaves', '0002_leavetransaction_balance_before'),
    ]

    operations = [
        migrations.AddField(
            model_name='leavebalance',
            name='pool_locked',
            field=models.BooleanField(default=False),
        ),
    ]