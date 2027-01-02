from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='employeeprofile',
            name='work_from_home',
            field=models.BooleanField(
                default=False,
                help_text='If enabled, employee may sign in and mark attendance from any location.',
            ),
        ),
    ]