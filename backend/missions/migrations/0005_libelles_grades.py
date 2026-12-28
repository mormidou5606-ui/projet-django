"""Appellations françaises des grades et des corps."""

from django.db import migrations, models

LIBELLES = [
    ('ip_1', 'Inspecteur principal de 1re classe', 'Inspecteur principal de 1ère classe'),
    ('ip_2', 'Inspecteur principal de 2e classe', 'Inspecteur principal de 2ème classe'),
    ('ip_3', 'Inspecteur principal de 3e classe', 'Inspecteur principal de 3ème classe'),
    ('inspecteur_1', 'Inspecteur de 1re classe', 'Inspecteur de 1ère classe'),
    ('inspecteur_2', 'Inspecteur de 2e classe', 'Inspecteur de 2ème classe'),
    ('inspecteur_3', 'Inspecteur de 3e classe', 'Inspecteur de 3ème classe'),
    ('ap_1', 'Assistant principal de 1re classe', 'Moussaïd principal de 1ère classe'),
    ('ap_2', 'Assistant principal de 2e classe', 'Moussaïd principal de 2ème classe'),
    ('assistant_1', 'Assistant de 1re classe', 'Moussaïd de 1ère classe'),
    ('assistant_2', 'Assistant de 2e classe', 'Moussaïd de 2ème classe'),
    ('moqaddem_chef', 'Moqaddem chef', 'Mokaddem-chef'),
    ('moqaddem', 'Moqaddem', 'Mokaddem'),
]


def renommer(apps, schema_editor):
    # Un libellé modifié par un administrateur est conservé.
    for code, ancien, nouveau in LIBELLES:
        apps.get_model('missions', 'Grade').objects.filter(code=code, libelle=ancien).update(libelle=nouveau)


def retablir(apps, schema_editor):
    for code, ancien, nouveau in LIBELLES:
        apps.get_model('missions', 'Grade').objects.filter(code=code, libelle=nouveau).update(libelle=ancien)


class Migration(migrations.Migration):

    dependencies = [
        ('missions', '0004_modeles_3d'),
    ]

    operations = [
        migrations.AlterField(
            model_name='grade',
            name='corps',
            field=models.CharField(choices=[('inspecteur_principal', 'Inspecteurs principaux'), ('inspecteur', 'Inspecteurs'), ('assistant_principal', 'Moussaïds principaux'), ('assistant', 'Moussaïds'), ('homme_de_rang', 'Hommes de rang')], max_length=25),
        ),
        migrations.RunPython(renommer, retablir),
    ]
