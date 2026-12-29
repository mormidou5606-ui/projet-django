"""Structures, agents et véhicules réunis dans l'application structures, sans copie de données."""

import django.contrib.gis.db.models.fields
import django.db.models.deletion
from django.conf import settings
from common.deplacements import deplacer_type
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ('teams', '0009_vers_territoire'),
        ('missions', '0009_vers_les_nouvelles_applications'),
        ('auth', '0012_alter_user_first_name_max_length'),
        ('contenttypes', '0002_remove_content_type_name'),
        ('referentiels', '0001_initial'),
        ('territoire', '0001_initial'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # Les tables existent déjà : seul l'état de Django change ici.
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name='Agent',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('matricule', models.CharField(max_length=20, unique=True)),
                        ('nom', models.CharField(max_length=80)),
                        ('prenom', models.CharField(max_length=80, verbose_name='prénom')),
                        ('position', models.CharField(choices=[('activite', 'En activité'), ('detachement', 'Détachement'), ('disposition', 'Mise à disposition'), ('non_activite', 'Non-activité')], default='activite', max_length=15)),
                        ('actif', models.BooleanField(default=True)),
                        ('cree_le', models.DateTimeField(auto_now_add=True, verbose_name='créé le')),
                        ('modifie_le', models.DateTimeField(auto_now=True, verbose_name='modifié le')),
                        ('grade', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='agents', to='referentiels.grade')),
                        ('user', models.OneToOneField(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='agent', to=settings.AUTH_USER_MODEL, verbose_name='compte utilisateur')),
                    ],
                    options={
                        'db_table': 'missions_agent',
                        'ordering': ['nom', 'prenom'],
                    },
                ),
                migrations.CreateModel(
                    name='StructureFA',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('name', models.CharField(max_length=200)),
                        ('type', models.CharField(choices=[('inspection', 'Inspection Générale'), ('commandement_regional', 'Commandement régional'), ('commandement_provincial', 'Commandement provincial / préfectoral'), ('garde_territoriale', 'Garde territoriale'), ('unite_intervention', "Unité d'intervention générale"), ('unite_soutien', 'Unité de soutien'), ('ecole_formation', 'École / centre de formation'), ('autre', 'Autre')], default='autre', max_length=30)),
                        ('description', models.TextField(blank=True)),
                        ('specialization', models.CharField(blank=True, max_length=200, verbose_name='Spécialisation')),
                        ('status', models.CharField(choices=[('disponible', 'Disponible'), ('en_mission', 'En mission'), ('indisponible', 'Indisponible'), ('a_confirmer', 'À confirmer')], default='disponible', max_length=20)),
                        ('contact_phone', models.CharField(blank=True, max_length=30)),
                        ('contact_email', models.EmailField(blank=True, max_length=254)),
                        ('address', models.CharField(blank=True, max_length=300)),
                        ('latitude', models.FloatField(blank=True, null=True)),
                        ('longitude', models.FloatField(blank=True, null=True)),
                        ('capacity', models.PositiveIntegerField(default=0, verbose_name='Capacité (personnes)')),
                        ('equipment', models.TextField(blank=True, verbose_name='Matériel / Équipements')),
                        ('created_at', models.DateTimeField(auto_now_add=True)),
                        ('updated_at', models.DateTimeField(auto_now=True)),
                        ('code', models.CharField(blank=True, max_length=30, null=True, unique=True)),
                        ('niveau', models.CharField(choices=[('inspection', 'Inspection générale'), ('commandement_regional', 'Commandement régional'), ('commandement_provincial', 'Commandement provincial'), ('unite', 'Unité'), ('groupement', 'Groupement'), ('sous_groupement', 'Sous-groupement'), ('section', 'Section'), ('annexe', 'Annexe'), ('equipe', 'Équipe'), ('formation_temporaire', 'Formation temporaire'), ('ecole', 'École'), ('centre_formation', 'Centre de formation')], default='unite', max_length=25)),
                        ('actif', models.BooleanField(default=True)),
                        ('position', models.GeneratedField(db_persist=True, expression=models.Func(models.Func(models.F('longitude'), models.F('latitude'), function='ST_MakePoint'), models.Value(4326), function='ST_SetSRID'), output_field=django.contrib.gis.db.models.fields.PointField(srid=4326))),
                        ('members', models.ManyToManyField(blank=True, related_name='teams', to=settings.AUTH_USER_MODEL)),
                        ('parent', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='enfants', to='structures.structurefa')),
                        ('province', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='structures', to='territoire.province')),
                        ('region', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='structures', to='territoire.region')),
                        ('responsable', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='structures_commandees', to='structures.agent')),
                    ],
                    options={
                        'verbose_name': 'structure FA',
                        'verbose_name_plural': 'structures FA',
                        'db_table': 'teams_rescueteam',
                        'ordering': ['name'],
                    },
                ),
                migrations.AddField(
                    model_name='agent',
                    name='structure',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='agents', to='structures.structurefa'),
                ),
                migrations.CreateModel(
                    name='Vehicule',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('immatriculation', models.CharField(max_length=20, unique=True)),
                        ('marque', models.CharField(blank=True, default='', max_length=60, verbose_name='marque et modèle')),
                        ('etat', models.CharField(choices=[('disponible', 'Disponible'), ('maintenance', 'En maintenance'), ('hors_service', 'Hors service')], default='disponible', max_length=15, verbose_name='état')),
                        ('actif', models.BooleanField(default=True)),
                        ('conducteur', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='vehicules_attitres', to='structures.agent')),
                        ('structure', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='vehicules', to='structures.structurefa')),
                        ('type', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='vehicules', to='referentiels.typevehicule')),
                    ],
                    options={
                        'verbose_name': 'véhicule',
                        'db_table': 'missions_vehicule',
                        'ordering': ['immatriculation'],
                    },
                ),
                migrations.AddIndex(
                    model_name='structurefa',
                    index=models.Index(fields=['type', 'niveau'], name='structure_type_niveau_idx'),
                ),
                migrations.AddConstraint(
                    model_name='structurefa',
                    constraint=models.CheckConstraint(condition=models.Q(('niveau__in', ['inspection', 'commandement_regional', 'commandement_provincial', 'unite', 'groupement', 'sous_groupement', 'section', 'annexe', 'equipe', 'formation_temporaire', 'ecole', 'centre_formation'])), name='structure_niveau_ck'),
                ),
                migrations.AddConstraint(
                    model_name='structurefa',
                    constraint=models.CheckConstraint(condition=models.Q(('parent__isnull', True), models.Q(('parent', models.F('id')), _negated=True), _connector='OR'), name='structure_parent_ck'),
                ),
                migrations.AddIndex(
                    model_name='agent',
                    index=models.Index(fields=['nom', 'prenom'], name='agent_nom_prenom_idx'),
                ),
                migrations.AddConstraint(
                    model_name='agent',
                    constraint=models.CheckConstraint(condition=models.Q(('position__in', ['activite', 'detachement', 'disposition', 'non_activite'])), name='agent_position_ck'),
                ),
                migrations.AddConstraint(
                    model_name='vehicule',
                    constraint=models.CheckConstraint(condition=models.Q(('etat__in', ['disponible', 'maintenance', 'hors_service'])), name='vehicule_etat_ck'),
                ),
            ],
        ),
        # Django déduit ce nom de colonne du nom du modèle. Les lignes ne changent pas.
        migrations.RunSQL(
            'ALTER TABLE teams_rescueteam_members RENAME COLUMN rescueteam_id TO structurefa_id',
            'ALTER TABLE teams_rescueteam_members RENAME COLUMN structurefa_id TO rescueteam_id',
        ),
        deplacer_type("teams.rescueteam", "structures.structurefa"),
        deplacer_type("missions.agent", "structures.agent"),
        deplacer_type("missions.vehicule", "structures.vehicule"),
    ]
