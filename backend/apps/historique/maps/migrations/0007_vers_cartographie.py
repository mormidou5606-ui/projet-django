"""Les modèles appartiennent désormais à l'application cartographie."""

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('cartographie', '0001_initial'),
        ('maps', '0006_vers_territoire_et_referentiels'),
    ]

    operations = [
        # Les tables existent déjà : seul l'état de Django change.
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.DeleteModel(name='ElementCarte'),
                migrations.DeleteModel(name='PointInteret'),
            ],
        ),
    ]
