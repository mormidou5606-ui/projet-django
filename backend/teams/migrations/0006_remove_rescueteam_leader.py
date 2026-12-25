from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ('teams', '0005_alter_rescueteam_type'),
    ]

    operations = [
        migrations.RemoveField(
            model_name='rescueteam',
            name='leader',
        ),
    ]
