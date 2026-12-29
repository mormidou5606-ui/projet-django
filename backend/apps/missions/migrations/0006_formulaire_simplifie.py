"""Champs retirés du formulaire rendus facultatifs, types de mission alignés sur le Dahir 1.17.71.

Aucune mission n'est modifiée : les types retirés sont désactivés, pas supprimés.
"""

from django.db import migrations, models

# code : (ancien libellé, ancien libellé court, nouveau libellé, nouveau libellé court)
LIBELLES = {
    "maintien_ordre": (
        "Maintien de l'ordre public",
        "Ordre public",
        "Contribution au maintien de l'ordre et de la sécurité publics",
        "Ordre et sécurité publics",
    ),
    "assistance_populations": (
        "Assistance aux populations",
        "Assistance",
        "Aide et assistance aux populations (calamités, catastrophes naturelles)",
        "Assistance",
    ),
    "protection_site": (
        "Protection de site sensible",
        "Site sensible",
        "Protection et garde (administrations, établissements publics, locaux)",
        "Protection et garde",
    ),
}
# Le Dahir ne nomme pas ces missions ; « secours_catastrophe » double l'assistance de l'art. 2.
RETIRES = [
    "securisation_evenement",
    "surveillance_frontaliere",
    "escorte",
    "patrouille_rurale",
    "secours_catastrophe",
]


def aligner(apps, schema_editor):
    types = apps.get_model("missions", "TypeMission").objects
    if not types.exists():
        return  # base neuve : la commande importer_referentiels crée la liste
    for code, (ancien, ancien_court, nouveau, court) in LIBELLES.items():
        # Un libellé modifié par un administrateur est conservé.
        types.filter(code=code, libelle=ancien, libelle_court=ancien_court).update(
            libelle=nouveau, libelle_court=court
        )
    types.filter(code__in=RETIRES).update(actif=False)
    types.get_or_create(
        code="autre_mission",
        defaults={
            "libelle": "Autre mission confiée dans la limite des compétences",
            "libelle_court": "Autre mission",
            "base_legale": "Dahir 1.17.71, art. 2 al. 2",
        },
    )


def retablir(apps, schema_editor):
    types = apps.get_model("missions", "TypeMission").objects
    for code, (ancien, ancien_court, nouveau, court) in LIBELLES.items():
        types.filter(code=code, libelle=nouveau, libelle_court=court).update(
            libelle=ancien, libelle_court=ancien_court
        )
    # « autre_mission » est gardé : des missions peuvent l'utiliser.
    types.filter(code__in=RETIRES).update(actif=True)


class Migration(migrations.Migration):
    dependencies = [("missions", "0005_libelles_grades")]

    operations = [
        migrations.AlterField(
            model_name="mission",
            name="chef_pressenti",
            field=models.CharField(blank=True, default="", max_length=100),
        ),
        migrations.AlterField(
            model_name="mission",
            name="effectif_prevu",
            field=models.PositiveSmallIntegerField(
                blank=True, null=True, verbose_name="effectif prévu"
            ),
        ),
        migrations.RunPython(aligner, retablir),
    ]
