from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('leaves', '0003_leavebalance_pool_locked'),
    ]

    operations = [
        migrations.AddField(
            model_name='leavetype',
            name='applicable_to_full_time',
            field=models.BooleanField(
                default=True,
                help_text='Full-time staff can see and apply when employee_can_apply is on.',
            ),
        ),
        migrations.AddField(
            model_name='leavetype',
            name='applicable_to_intern',
            field=models.BooleanField(
                default=True,
                help_text='Interns can see and apply when employee_can_apply is on.',
            ),
        ),
    ]