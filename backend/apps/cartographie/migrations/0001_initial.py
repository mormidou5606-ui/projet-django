"""La carte quitte l'ancienne application maps, sans copie de données."""

import apps.cartographie.models
import django.contrib.gis.db.models.fields
import django.core.validators
import django.db.models.deletion
import django.db.models.functions.text
import django.db.models.lookups
from django.conf import settings
from common.deplacements import deplacer_type
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ('maps', '0006_vers_territoire_et_referentiels'),
        ('auth', '0012_alter_user_first_name_max_length'),
        ('contenttypes', '0002_remove_content_type_name'),
        ('missions', '0009_vers_les_nouvelles_applications'),
        ('referentiels', '0001_initial'),
        ('territoire', '0001_initial'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # Les tables existent déjà : seul l'état de Django change.
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name='ElementCarte',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('modele', models.CharField(choices=[('agent', 'Agent FA (générique)'), ('sergent', 'Fichier « 1 - Sergent »'), ('sergent_chef', 'Fichier « 2 - Sergent-chef »'), ('adjudant', 'Fichier « 3 - Adjudant »'), ('adjudant_chef', 'Fichier « 4 - Adjudant-chef »'), ('sous_lieutenant', 'Fichier « 1 - Sous-lieutenant »'), ('lieutenant', 'Fichier « 2 - Lieutenant »'), ('capitaine', 'Fichier « 3 - Capitaine »'), ('commandant', 'Fichier « 1 - Commandant »'), ('lieutenant_colonel', 'Fichier « 2 - Lieutenant-colonel »'), ('colonel', 'Fichier « 3 - Colonel »'), ('colonel_major', 'Fichier « 4 - Colonel Major »'), ('fourgon', 'Fourgon FA')], max_length=20, verbose_name='modèle')),
                        ('position', django.contrib.gis.db.models.fields.PointField(srid=4326)),
                        ('orientation', models.PositiveSmallIntegerField(default=0, help_text="Degrés, sens horaire ; 0 : de face pour l'observateur.")),
                        ('grade', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='+', to='referentiels.grade')),
                        ('mission', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='elements', to='missions.mission')),
                        ('type_vehicule', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='+', to='referentiels.typevehicule')),
                    ],
                    options={
                        'verbose_name': 'élément de la carte',
                        'verbose_name_plural': 'éléments de la carte',
                        'db_table': 'maps_elementcarte',
                        'ordering': ['id'],
                        'constraints': [models.CheckConstraint(condition=models.Q(('modele__in', ['agent', 'sergent', 'sergent_chef', 'adjudant', 'adjudant_chef', 'sous_lieutenant', 'lieutenant', 'capitaine', 'commandant', 'lieutenant_colonel', 'colonel', 'colonel_major', 'fourgon'])), name='element_modele_ck'), models.CheckConstraint(condition=models.Q(('grade__isnull', True), ('type_vehicule__isnull', True), _connector='OR'), name='element_grade_ou_vehicule_ck'), models.CheckConstraint(condition=models.Q(('orientation__lt', 360)), name='element_orientation_ck')],
                    },
                ),
                migrations.CreateModel(
                    name='PointInteret',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('identifiant', models.CharField(default=apps.cartographie.models.nouvel_identifiant, help_text='Référence stable, reprise de la source si elle existe.', max_length=120, unique=True)),
                        ('nom', models.CharField(max_length=200)),
                        ('categorie', models.CharField(choices=[('inspection', 'Inspections générales'), ('commandement', 'Commandements régionaux'), ('administration', 'Administrations provinciales et préfectorales'), ('unite', 'Unités, casernes et postes'), ('formation', 'Centres de formation'), ('service', 'Services administratifs et sociaux'), ('sante', 'Établissements de santé'), ('social', 'Infrastructures sociales')], max_length=20, verbose_name='catégorie')),
                        ('position', django.contrib.gis.db.models.fields.PointField(blank=True, null=True, srid=4326)),
                        ('description', models.TextField(blank=True, default='', max_length=2000)),
                        ('source', models.CharField(max_length=300)),
                        ('source_url', models.URLField(blank=True, default='', max_length=500, validators=[django.core.validators.URLValidator(schemes=['http', 'https'])], verbose_name='lien de la source')),
                        ('statut', models.CharField(choices=[('a_verifier', 'À vérifier'), ('verifie', 'Vérifié')], default='a_verifier', max_length=10)),
                        ('date_verification', models.DateField(blank=True, null=True, verbose_name='date de vérification')),
                        ('est_demo', models.BooleanField(default=False, editable=False, verbose_name='donnée de démonstration')),
                        ('actif', models.BooleanField(default=True, help_text='Décoché : archivé, absent de la carte.')),
                        ('cree_le', models.DateTimeField(auto_now_add=True, verbose_name='créé le')),
                        ('modifie_le', models.DateTimeField(auto_now=True, verbose_name='modifié le')),
                        ('commune', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='points_interet', to='territoire.commune')),
                        ('cree_par', models.ForeignKey(blank=True, help_text='Vide pour un import en ligne de commande.', null=True, on_delete=django.db.models.deletion.PROTECT, related_name='+', to=settings.AUTH_USER_MODEL, verbose_name='créé par')),
                        ('modifie_par', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='+', to=settings.AUTH_USER_MODEL, verbose_name='modifié par')),
                        ('province', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='points_interet', to='territoire.province')),
                        ('region', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='points_interet', to='territoire.region', verbose_name='région')),
                        ('verifie_par', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='+', to=settings.AUTH_USER_MODEL, verbose_name='vérifié par')),
                    ],
                    options={
                        'verbose_name': "point d'intérêt",
                        'verbose_name_plural': "points d'intérêt",
                        'db_table': 'maps_pointinteret',
                        'ordering': ['nom', 'id'],
                        'indexes': [models.Index(fields=['est_demo', 'actif', 'categorie'], name='poi_espace_categorie_idx')],
                        'constraints': [models.CheckConstraint(condition=models.Q(('categorie__in', ['inspection', 'commandement', 'administration', 'unite', 'formation', 'service', 'sante', 'social'])), name='poi_categorie_ck'), models.CheckConstraint(condition=models.Q(('statut__in', ['a_verifier', 'verifie'])), name='poi_statut_ck'), models.CheckConstraint(condition=models.Q(('nom__isnull', False), django.db.models.lookups.GreaterThanOrEqual(django.db.models.functions.text.Length(django.db.models.functions.text.Trim('nom')), 1)), name='poi_nom_ck'), models.CheckConstraint(condition=models.Q(('source__isnull', False), django.db.models.lookups.GreaterThanOrEqual(django.db.models.functions.text.Length(django.db.models.functions.text.Trim('source')), 1)), name='poi_source_ck'), models.CheckConstraint(condition=models.Q(models.Q(('statut', 'verifie'), _negated=True), ('date_verification__isnull', False), _connector='OR'), name='poi_verification_ck')],
                    },
                ),
            ],
        ),
        deplacer_type("maps.pointinteret", "cartographie.pointinteret"),
        deplacer_type("maps.elementcarte", "cartographie.elementcarte"),
    ]
