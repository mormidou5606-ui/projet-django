"""Les habilitations rejoignent les comptes, sans copie de données."""

import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from common.deplacements import deplacer_type
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('missions', '0009_vers_les_nouvelles_applications'),
        ('auth', '0012_alter_user_first_name_max_length'),
        ('contenttypes', '0002_remove_content_type_name'),
        ('accounts', '0005_retrait_audit'),
        ('structures', '0001_initial'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # Les tables existent déjà : seul l'état de Django change.
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name='Habilitation',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('role', models.CharField(choices=[('inspection', 'Inspection générale'), ('cmd_regional', 'Commandement régional'), ('cmd_provincial', 'Commandement provincial'), ('chef_unite', "Chef d'unité"), ('operateur', 'Opérateur'), ('lecteur', 'Lecteur'), ('admin', 'Administration technique')], max_length=20, verbose_name='rôle')),
                        ('date_debut', models.DateField(default=django.utils.timezone.localdate, verbose_name='début')),
                        ('date_fin', models.DateField(blank=True, null=True, verbose_name='fin')),
                        ('motif', models.CharField(blank=True, default='', max_length=200)),
                        ('accorde_le', models.DateTimeField(auto_now_add=True, verbose_name='accordée le')),
                        ('accorde_par', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='+', to=settings.AUTH_USER_MODEL, verbose_name='accordée par')),
                    ],
                    options={
                        'db_table': 'missions_habilitation',
                        'ordering': ['user', '-date_debut'],
                    },
                ),
                migrations.AddField(
                    model_name='habilitation',
                    name='structure',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='habilitations', to='structures.structurefa'),
                ),
                migrations.AddField(
                    model_name='habilitation',
                    name='user',
                    field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='habilitations', to=settings.AUTH_USER_MODEL, verbose_name='utilisateur'),
                ),
                migrations.AddIndex(
                    model_name='habilitation',
                    index=models.Index(fields=['user', 'date_fin'], name='habilitation_user_fin_idx'),
                ),
                migrations.AddIndex(
                    model_name='habilitation',
                    index=models.Index(condition=models.Q(('date_fin__isnull', True)), fields=['user'], name='habilitation_ouverte_idx'),
                ),
                migrations.AddConstraint(
                    model_name='habilitation',
                    constraint=models.CheckConstraint(condition=models.Q(('role__in', ['inspection', 'cmd_regional', 'cmd_provincial', 'chef_unite', 'operateur', 'lecteur', 'admin'])), name='habilitation_role_ck'),
                ),
                migrations.AddConstraint(
                    model_name='habilitation',
                    constraint=models.CheckConstraint(condition=models.Q(('date_fin__isnull', True), ('date_fin__gte', models.F('date_debut')), _connector='OR'), name='habilitation_dates_ck'),
                ),
                migrations.AddConstraint(
                    model_name='habilitation',
                    constraint=models.UniqueConstraint(condition=models.Q(('date_fin__isnull', True)), fields=('user', 'role', 'structure'), name='habilitation_ouverte_uk'),
                ),
            ],
        ),
        deplacer_type("missions.habilitation", "accounts.habilitation"),
    ]
