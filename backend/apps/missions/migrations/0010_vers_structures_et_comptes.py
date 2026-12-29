"""Agents et véhicules appartiennent à structures, les habilitations à accounts."""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0006_habilitation'),
        ('missions', '0009_vers_les_nouvelles_applications'),
        ('teams', '0010_sans_responsable'),
        ('structures', '0001_initial'),
    ]

    operations = [
        # Les tables existent déjà : seul l'état de Django change.
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.AlterField(
                    model_name='affectationagent',
                    name='agent',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='affectations', to='structures.agent'),
                ),
                migrations.AlterField(
                    model_name='transition',
                    name='habilitation',
                    field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='transitions', to='accounts.habilitation'),
                ),
                migrations.AlterField(
                    model_name='affectationvehicule',
                    name='vehicule',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='affectations', to='structures.vehicule'),
                ),
                migrations.AlterField(
                    model_name='mission',
                    name='structure',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='missions', to='structures.structurefa', verbose_name='unité concernée'),
                ),
                migrations.DeleteModel(name='Habilitation'),
                migrations.DeleteModel(name='Vehicule'),
                migrations.DeleteModel(name='Agent'),
            ],
        ),
    ]
