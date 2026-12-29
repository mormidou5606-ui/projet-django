"""Les référentiels quittent l'application missions, sans copie de données."""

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
                    name='TypeMission',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('code', models.CharField(max_length=40, unique=True)),
                        ('libelle', models.CharField(max_length=80, unique=True, verbose_name='libellé')),
                        ('libelle_court', models.CharField(max_length=30, verbose_name='libellé court')),
                        ('base_legale', models.CharField(max_length=120, verbose_name='base légale')),
                        ('base_a_confirmer', models.BooleanField(default=False, verbose_name='base légale à confirmer')),
                        ('actif', models.BooleanField(default=True)),
                    ],
                    options={
                        'verbose_name': 'type de mission',
                        'verbose_name_plural': 'types de mission',
                        'db_table': 'missions_typemission',
                        'ordering': ['libelle'],
                    },
                ),
                migrations.CreateModel(
                    name='ArticleMateriel',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('designation', models.CharField(max_length=120, unique=True, verbose_name='désignation')),
                        ('categorie', models.CharField(max_length=60, verbose_name='catégorie')),
                        ('stock_total', models.PositiveIntegerField(default=0)),
                        ('actif', models.BooleanField(default=True)),
                    ],
                    options={
                        'verbose_name': 'article de matériel',
                        'verbose_name_plural': 'articles de matériel',
                        'db_table': 'missions_articlemateriel',
                        'ordering': ['designation'],
                        'constraints': [models.CheckConstraint(condition=models.Q(('stock_total__gte', 0)), name='article_stock_ck')],
                    },
                ),
                migrations.CreateModel(
                    name='Fonction',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('code', models.CharField(max_length=30, unique=True)),
                        ('libelle', models.CharField(max_length=60, unique=True, verbose_name='libellé')),
                        ('est_chef', models.BooleanField(default=False, verbose_name='chef de mission')),
                        ('ordre', models.PositiveSmallIntegerField(default=0)),
                    ],
                    options={
                        'db_table': 'missions_fonction',
                        'ordering': ['ordre', 'libelle'],
                        'constraints': [models.UniqueConstraint(condition=models.Q(('est_chef', True)), fields=('est_chef',), name='fonction_chef_unique_uk')],
                    },
                ),
                migrations.CreateModel(
                    name='Grade',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('code', models.CharField(max_length=30, unique=True)),
                        ('libelle', models.CharField(max_length=80, unique=True, verbose_name='libellé')),
                        ('corps', models.CharField(choices=[('inspecteur_principal', 'Inspecteurs principaux'), ('inspecteur', 'Inspecteurs'), ('assistant_principal', 'Moussaïds principaux'), ('assistant', 'Moussaïds'), ('homme_de_rang', 'Hommes de rang')], max_length=25)),
                        ('rang', models.PositiveSmallIntegerField(help_text='1 = le plus élevé', unique=True)),
                        ('equivalence_far', models.CharField(blank=True, max_length=60, null=True, verbose_name='équivalence FAR')),
                        ('modele_3d', models.CharField(blank=True, choices=[('agent', 'Agent FA (générique)'), ('sergent', 'Fichier « 1 - Sergent »'), ('sergent_chef', 'Fichier « 2 - Sergent-chef »'), ('adjudant', 'Fichier « 3 - Adjudant »'), ('adjudant_chef', 'Fichier « 4 - Adjudant-chef »'), ('sous_lieutenant', 'Fichier « 1 - Sous-lieutenant »'), ('lieutenant', 'Fichier « 2 - Lieutenant »'), ('capitaine', 'Fichier « 3 - Capitaine »'), ('commandant', 'Fichier « 1 - Commandant »'), ('lieutenant_colonel', 'Fichier « 2 - Lieutenant-colonel »'), ('colonel', 'Fichier « 3 - Colonel »'), ('colonel_major', 'Fichier « 4 - Colonel Major »')], help_text="Vide : le grade n'est pas plaçable sur la carte.", max_length=20, null=True, verbose_name='modèle 3D')),
                    ],
                    options={
                        'db_table': 'missions_grade',
                        'ordering': ['rang'],
                        'constraints': [models.CheckConstraint(condition=models.Q(('corps__in', ['inspecteur_principal', 'inspecteur', 'assistant_principal', 'assistant', 'homme_de_rang'])), name='grade_corps_ck'), models.CheckConstraint(condition=models.Q(('modele_3d__in', ['agent', 'sergent', 'sergent_chef', 'adjudant', 'adjudant_chef', 'sous_lieutenant', 'lieutenant', 'capitaine', 'commandant', 'lieutenant_colonel', 'colonel', 'colonel_major']), ('modele_3d__isnull', True), _connector='OR'), name='grade_modele_ck'), models.CheckConstraint(condition=models.Q(('rang__gt', 0)), name='grade_rang_ck')],
                    },
                ),
                migrations.CreateModel(
                    name='TypeVehicule',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('code', models.CharField(max_length=30, unique=True)),
                        ('libelle', models.CharField(max_length=80, unique=True, verbose_name='libellé')),
                        ('modele_3d', models.CharField(blank=True, choices=[('fourgon', 'Fourgon FA')], help_text="Vide : le véhicule n'est pas plaçable sur la carte.", max_length=20, null=True, verbose_name='modèle 3D')),
                    ],
                    options={
                        'verbose_name': 'type de véhicule',
                        'verbose_name_plural': 'types de véhicule',
                        'db_table': 'missions_typevehicule',
                        'ordering': ['libelle'],
                        'constraints': [models.CheckConstraint(condition=models.Q(('modele_3d__in', ['fourgon']), ('modele_3d__isnull', True), _connector='OR'), name='type_vehicule_modele_ck')],
                    },
                ),
            ],
        ),
        deplacer_type("missions.grade", "referentiels.grade"),
        deplacer_type("missions.fonction", "referentiels.fonction"),
        deplacer_type("missions.typemission", "referentiels.typemission"),
        deplacer_type("missions.typevehicule", "referentiels.typevehicule"),
        deplacer_type("missions.articlemateriel", "referentiels.articlemateriel"),
    ]
