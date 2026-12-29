"""Modèle 3D des hommes de rang : l'agent en gilet."""

from django.db import migrations

CODES = ["moqaddem_chef", "moqaddem", "mokhazni"]


def associer(apps, schema_editor):
    # Un modèle déjà réglé par un administrateur est conservé.
    apps.get_model("missions", "Grade").objects.filter(code__in=CODES, modele_3d=None).update(
        modele_3d="agent"
    )


def dissocier(apps, schema_editor):
    apps.get_model("missions", "Grade").objects.filter(code__in=CODES, modele_3d="agent").update(
        modele_3d=None
    )


class Migration(migrations.Migration):
    dependencies = [("missions", "0006_formulaire_simplifie")]

    operations = [migrations.RunPython(associer, dissocier)]
