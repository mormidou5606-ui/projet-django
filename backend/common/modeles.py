"""Éléments communs aux modèles : listes fermées et tables en ajout seul."""

import re
import unicodedata

from django.db import models
from django.db.models.functions import Length, Trim
from django.db.models.lookups import GreaterThanOrEqual


def choix_ck(nom, champ, choix, facultatif=False):
    """Contrainte CHECK : la colonne n'accepte que les valeurs de `choix`."""
    condition = models.Q(**{f"{champ}__in": choix.values})
    if facultatif:
        condition |= models.Q(**{f"{champ}__isnull": True})
    return models.CheckConstraint(condition=condition, name=nom)


def renseigne(champ, minimum=1):
    """Vrai si le texte compte au moins `minimum` caractères hors espaces.

    Le test NOT NULL est explicite : un CHECK qui vaut NULL est accepté par PostgreSQL.
    """
    return models.Q(**{f"{champ}__isnull": False}) & models.Q(
        GreaterThanOrEqual(Length(Trim(champ)), minimum)
    )


def cle_nom(texte):
    """Forme comparable d'un nom : sans accent, casse ni ponctuation, « d' » lu « de »."""
    texte = re.sub(r"\bd['’]\s*", "de ", texte, flags=re.IGNORECASE)
    sans_accent = unicodedata.normalize("NFKD", texte)
    return re.sub(r"[^a-z0-9]+", "", sans_accent.lower())


def cle_province(nom):
    """Clé d'une province, sans la mention « Province de » ou « Préfecture de »."""
    cle = cle_nom(nom)
    for prefixe in ("provincede", "prefecturede"):
        cle = cle.removeprefix(prefixe)
    return cle


class AjoutSeulErreur(TypeError):
    pass


class AjoutSeulQuerySet(models.QuerySet):
    def _refus(self, *args, **kwargs):
        raise AjoutSeulErreur(f"{self.model.__name__} : modification et suppression interdites.")

    update = bulk_update = delete = update_or_create = _refus


class AjoutSeul(models.Model):
    """Historique non modifiable (RG-31, C18).

    Seule la suppression en cascade d'une mission (C13) efface ses lignes.
    """

    objects = AjoutSeulQuerySet.as_manager()

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise AjoutSeulErreur(f"{type(self).__name__} : modification interdite.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise AjoutSeulErreur(f"{type(self).__name__} : suppression interdite.")
