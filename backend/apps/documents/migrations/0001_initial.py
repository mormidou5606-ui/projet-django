"""Les pièces jointes quittent l'application missions, sans copie de données."""

import apps.documents.models
import django.db.models.deletion
from django.conf import settings
from common.deplacements import deplacer_type
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ('missions', '0008_retrait_site_protege'),
        ('auth', '0012_alter_user_first_name_max_length'),
        ('contenttypes', '0002_remove_content_type_name'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # Les tables existent déjà : seul l'état de Django change.
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name='Document',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('nature', models.CharField(choices=[('ordre_mission', 'Ordre de mission'), ('piece_mission', 'Pièce de la mission'), ('piece_compte_rendu', 'Pièce du compte rendu')], max_length=20)),
                        ('fichier', models.FileField(max_length=255, storage=apps.documents.models.stockage_documents, upload_to=apps.documents.models.chemin_document)),
                        ('nom_original', models.CharField(max_length=255)),
                        ('type_mime', models.CharField(choices=[('application/pdf', 'PDF'), ('image/jpeg', 'JPEG'), ('image/png', 'PNG')], max_length=40)),
                        ('taille', models.PositiveIntegerField(help_text='Octets')),
                        ('empreinte_sha256', models.CharField(max_length=64)),
                        ('depose_le', models.DateTimeField(auto_now_add=True)),
                        ('compte_rendu', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name='documents', to='missions.compterendu')),
                        ('depose_par', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='+', to=settings.AUTH_USER_MODEL)),
                        ('mission', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='documents', to='missions.mission')),
                    ],
                    options={
                        'db_table': 'missions_document',
                        'ordering': ['depose_le', 'id'],
                        'constraints': [models.CheckConstraint(condition=models.Q(('nature__in', ['ordre_mission', 'piece_mission', 'piece_compte_rendu'])), name='document_nature_ck'), models.CheckConstraint(condition=models.Q(('type_mime__in', ['application/pdf', 'image/jpeg', 'image/png'])), name='document_mime_ck'), models.CheckConstraint(condition=models.Q(('taille__gte', 1), ('taille__lte', 10485760)), name='document_taille_ck'), models.CheckConstraint(condition=models.Q(models.Q(('compte_rendu__isnull', False), ('nature', 'piece_compte_rendu')), models.Q(models.Q(('nature', 'piece_compte_rendu'), _negated=True), ('compte_rendu__isnull', True)), _connector='OR'), name='document_compterendu_ck'), models.UniqueConstraint(condition=models.Q(('nature', 'ordre_mission')), fields=('mission',), name='document_ordre_unique_uk')],
                    },
                ),
            ],
        ),
        deplacer_type("missions.document", "documents.document"),
    ]
