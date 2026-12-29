"""Le journal d'audit quitte l'application accounts, sans copie de données."""

from common.deplacements import deplacer_type
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ('accounts', '0004_audit_details'),
        ('auth', '0012_alter_user_first_name_max_length'),
        ('contenttypes', '0002_remove_content_type_name'),
    ]

    operations = [
        # Les tables existent déjà : seul l'état de Django change.
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name='AuditEntry',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('actor_id', models.PositiveBigIntegerField()),
                        ('method', models.CharField(max_length=8)),
                        ('route', models.CharField(max_length=120)),
                        ('target', models.PositiveBigIntegerField(null=True)),
                        ('created_at', models.DateTimeField(auto_now_add=True, db_index=True)),
                        ('action', models.CharField(default='requete', max_length=40)),
                        ('objet_type', models.CharField(blank=True, max_length=40, null=True)),
                        ('resultat', models.CharField(choices=[('succes', 'Succès'), ('refus', 'Refus'), ('erreur', 'Erreur')], default='succes', max_length=10)),
                        ('adresse_ip', models.GenericIPAddressField(blank=True, null=True)),
                        ('details', models.JSONField(blank=True, default=dict)),
                    ],
                    options={
                        'db_table': 'accounts_auditentry',
                        'indexes': [models.Index(fields=['actor_id', 'created_at'], name='audit_acteur_date_idx'), models.Index(fields=['objet_type', 'target'], name='audit_objet_idx')],
                        'constraints': [models.CheckConstraint(condition=models.Q(('resultat__in', ['succes', 'refus', 'erreur'])), name='audit_resultat_ck')],
                    },
                ),
            ],
        ),
        deplacer_type("accounts.auditentry", "audit.auditentry"),
    ]
