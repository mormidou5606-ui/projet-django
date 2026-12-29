"""Région, Province et Commune quittent l'application missions, sans copie de données."""

import django.contrib.gis.db.models.fields
import django.db.models.deletion
from common.deplacements import deplacer_type
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ('missions', '0008_retrait_site_protege'),
        ('auth', '0012_alter_user_first_name_max_length'),
        ('contenttypes', '0002_remove_content_type_name'),
    ]

    operations = [
        # Les tables existent déjà : seul l'état de Django change.
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name='Region',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('code', models.CharField(max_length=10, unique=True)),
                        ('nom', models.CharField(max_length=120)),
                    ],
                    options={
                        'verbose_name': 'région',
                        'db_table': 'missions_region',
                        'ordering': ['code'],
                    },
                ),
                migrations.CreateModel(
                    name='Province',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('code', models.CharField(max_length=10, unique=True)),
                        ('nom', models.CharField(max_length=120)),
                        ('region', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='provinces', to='territoire.region')),
                    ],
                    options={
                        'verbose_name': 'province ou préfecture',
                        'verbose_name_plural': 'provinces et préfectures',
                        'db_table': 'missions_province',
                        'ordering': ['nom'],
                    },
                ),
                migrations.CreateModel(
                    name='Commune',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('nom', models.CharField(max_length=120)),
                        ('contour', django.contrib.gis.db.models.fields.MultiPolygonField(blank=True, null=True, srid=4326)),
                        ('province', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='communes', to='territoire.province')),
                    ],
                    options={
                        'db_table': 'missions_commune',
                        'ordering': ['nom'],
                        'constraints': [models.UniqueConstraint(fields=('province', 'nom'), name='commune_province_nom_uk')],
                    },
                ),
            ],
        ),
        deplacer_type("missions.region", "territoire.region"),
        deplacer_type("missions.province", "territoire.province"),
        deplacer_type("missions.commune", "territoire.commune"),
    ]
