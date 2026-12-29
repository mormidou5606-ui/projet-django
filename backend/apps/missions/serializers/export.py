"""Colonnes de l'export CSV et Excel."""

from django.utils import timezone


# Ni le chef ni les coordonnées : donnée personnelle et position opérationnelle (RG-32).
COLONNES_EXPORT = (
    ("reference", lambda m: m.reference),
    ("intitule", lambda m: m.intitule),
    ("type", lambda m: m.type.libelle),
    ("priorite", lambda m: m.get_priorite_display()),
    ("statut", lambda m: m.get_statut_display()),
    ("region", lambda m: m.commune.province.region.nom),
    ("province", lambda m: m.commune.province.nom),
    ("commune", lambda m: m.commune.nom),
    ("lieu", lambda m: m.lieu),
    ("debut_prevu", lambda m: heure_locale(m.debut_prevu)),
    ("fin_prevue", lambda m: heure_locale(m.fin_prevue)),
    ("structure", lambda m: m.structure.name),
    ("effectif_prevu", lambda m: m.effectif_prevu),
    ("confidentialite", lambda m: m.get_confidentialite_display()),
)


def heure_locale(valeur):
    return timezone.localtime(valeur).strftime("%Y-%m-%d %H:%M")


def lignes_export(missions):
    for m in missions:
        yield [lire(m) for _, lire in COLONNES_EXPORT]
