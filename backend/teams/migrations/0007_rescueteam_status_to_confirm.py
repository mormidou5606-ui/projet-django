from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('teams', '0006_remove_rescueteam_leader'),
    ]

    operations = [
        migrations.AlterField(
            model_name='rescueteam',
            name='status',
            field=models.CharField(
                choices=[
                    ('disponible', 'Disponible'),
                    ('en_mission', 'En mission'),
                    ('indisponible', 'Indisponible'),
                    ('a_confirmer', 'À confirmer'),
                ],
                default='disponible',
                max_length=20,
            ),
        ),
    ]
