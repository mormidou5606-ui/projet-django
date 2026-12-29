"""Territoire, référentiels et documents ont leurs propres applications."""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('documents', '0001_initial'),
        ('maps', '0006_vers_territoire_et_referentiels'),
        ('missions', '0008_retrait_site_protege'),
        ('referentiels', '0001_initial'),
        ('teams', '0009_vers_territoire'),
        ('territoire', '0001_initial'),
    ]

    operations = [
        # Les tables existent déjà : seul l'état de Django change.
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.AlterField(
                    model_name='allocationmateriel',
                    name='article',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='allocations', to='referentiels.articlemateriel'),
                ),
                migrations.AlterField(
                    model_name='besoinmateriel',
                    name='article',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='+', to='referentiels.articlemateriel'),
                ),
                migrations.AlterField(
                    model_name='mission',
                    name='commune',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='missions', to='territoire.commune'),
                ),
                migrations.AlterField(
                    model_name='affectationagent',
                    name='fonction',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='affectations', to='referentiels.fonction'),
                ),
                migrations.AlterField(
                    model_name='agent',
                    name='grade',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='agents', to='referentiels.grade'),
                ),
                migrations.AlterField(
                    model_name='mission',
                    name='type',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='missions', to='referentiels.typemission'),
                ),
                migrations.AlterField(
                    model_name='besoinvehicule',
                    name='type',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='+', to='referentiels.typevehicule'),
                ),
                migrations.AlterField(
                    model_name='vehicule',
                    name='type',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='vehicules', to='referentiels.typevehicule'),
                ),
                migrations.DeleteModel(name='Document'),
                migrations.DeleteModel(name='Commune'),
                migrations.DeleteModel(name='Province'),
                migrations.DeleteModel(name='Region'),
                migrations.DeleteModel(name='Fonction'),
                migrations.DeleteModel(name='Grade'),
                migrations.DeleteModel(name='TypeMission'),
                migrations.DeleteModel(name='TypeVehicule'),
                migrations.DeleteModel(name='ArticleMateriel'),
            ],
        ),
    ]
