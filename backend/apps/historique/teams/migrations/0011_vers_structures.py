"""Le modèle devient StructureFA, dans l'application structures."""

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('missions', '0010_vers_structures_et_comptes'),
        ('teams', '0010_sans_responsable'),
    ]

    operations = [
        # Les tables existent déjà : seul l'état de Django change.
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.DeleteModel(name='RescueTeam'),
            ],
        ),
    ]
