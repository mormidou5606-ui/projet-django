"""Déplacement d'un modèle vers une autre application, sans toucher à sa table.

La migration qui crée le modèle dans sa nouvelle application le fait dans l'état de Django
seulement (`SeparateDatabaseAndState`). Le type de contenu et les permissions changent alors
de nom en place : leurs identifiants, donc les droits déjà accordés, sont conservés.
"""

from django.contrib.contenttypes.models import ContentType
from django.db import migrations
from django.db.models import Q

ACTIONS = ("add", "change", "delete", "view")


def _renommer(apps, alias, source, cible):
    Type = apps.get_model("contenttypes", "ContentType")
    Permission = apps.get_model("auth", "Permission")
    types = Type.objects.using(alias)
    ancien = types.filter(app_label=source[0], model=source[1]).first()
    # Base neuve : les types de contenu ne sont créés qu'après toutes les migrations.
    if ancien is None:
        return
    # Une migration interrompue en chemin a pu créer un type vide sous le nouveau nom.
    doublon = types.filter(app_label=cible[0], model=cible[1]).first()
    if doublon is not None:
        droits = Permission.objects.using(alias).filter(content_type_id=doublon.pk)
        if droits.filter(Q(user__isnull=False) | Q(group__isnull=False)).exists():
            return
        doublon.delete(using=alias)
    ancien.app_label, ancien.model = cible
    ancien.save(using=alias, update_fields=["app_label", "model"])
    if source[1] != cible[1]:
        for action in ACTIONS:
            Permission.objects.using(alias).filter(
                content_type_id=ancien.pk, codename=f"{action}_{source[1]}"
            ).update(codename=f"{action}_{cible[1]}")
    ContentType.objects.clear_cache()


def deplacer_type(source, cible):
    """Opération réversible. Exemple : `deplacer_type("missions.region", "territoire.region")`."""
    source, cible = source.split("."), cible.split(".")
    return migrations.RunPython(
        lambda apps, editeur: _renommer(apps, editeur.connection.alias, source, cible),
        lambda apps, editeur: _renommer(apps, editeur.connection.alias, cible, source),
    )
