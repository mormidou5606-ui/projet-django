"""La carte désigne les modèles des applications territoire et referentiels."""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('maps', '0005_elements_grades'),
        ('referentiels', '0001_initial'),
        ('territoire', '0001_initial'),
    ]

    operations = [
        # Les tables existent déjà : seul l'état de Django change.
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.AlterField(
                    model_name='elementcarte',
                    name='grade',
                    field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='+', to='referentiels.grade'),
                ),
                migrations.AlterField(
                    model_name='elementcarte',
                    name='type_vehicule',
                    field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='+', to='referentiels.typevehicule'),
                ),
                migrations.AlterField(
                    model_name='pointinteret',
                    name='commune',
                    field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='points_interet', to='territoire.commune'),
                ),
                migrations.AlterField(
                    model_name='pointinteret',
                    name='province',
                    field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='points_interet', to='territoire.province'),
                ),
                migrations.AlterField(
                    model_name='pointinteret',
                    name='region',
                    field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='points_interet', to='territoire.region', verbose_name='région'),
                ),
            ],
        ),
    ]
