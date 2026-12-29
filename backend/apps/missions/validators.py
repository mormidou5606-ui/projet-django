"""Règles portant sur une mission ou un compte rendu, sans écriture en base."""

from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .models.execution import Objectifs
from .models.mission import DUREE_MAX, Fondement


def province_de(structure):
    """Province de la structure, ou celle de son parent le plus proche."""
    vues = set()
    while structure and structure.pk not in vues:
        if structure.province_id:
            return structure.province_id
        vues.add(structure.pk)
        structure = structure.parent
    return None


def controler_mission(mission, debut_change):
    """Règles portant sur la mission elle-même (C1, C2, C6 à C9)."""
    erreurs = {}
    urgence = mission.fondement_emploi == Fondement.URGENCE_GOUVERNEUR
    # Une urgence peut commencer immédiatement (art. 21 al. 2).
    if debut_change and not urgence and mission.debut_prevu < timezone.now():
        erreurs["start_at"] = "Le début doit être dans le futur."
    if mission.fin_prevue <= mission.debut_prevu:
        erreurs["end_at"] = "La fin doit être après le début."
    elif mission.fin_prevue - mission.debut_prevu > DUREE_MAX:
        erreurs["end_at"] = "La durée ne peut pas dépasser 366 jours."
    effectif = mission.effectif_prevu
    if mission.pk and effectif and effectif < (n := mission.affectations_agents.count()):
        erreurs["staff"] = f"L'effectif ne peut pas être inférieur aux {n} agents déjà affectés."

    structure = mission.structure
    if not structure.actif:
        erreurs["unit_id"] = "Structure désactivée."
    hors_province = province_de(structure) != mission.commune.province_id
    if mission.fondement_emploi == Fondement.GARDE_TERRITORIALE:
        if structure.type != "garde_territoriale":
            erreurs["unit_id"] = "Ce fondement exige une unité de garde territoriale (art. 17)."
        elif hors_province:
            erreurs["unit_id"] = "La garde territoriale n'est employée que dans sa province (art. 17)."
    elif urgence:
        if structure.type != "unite_intervention":
            erreurs["unit_id"] = "L'urgence concerne une unité d'intervention générale (art. 21)."
        elif hors_province:
            erreurs["unit_id"] = "L'urgence est limitée au ressort du gouverneur (art. 21)."
    elif mission.fondement_emploi == Fondement.INTERVENTION_GENERALE:
        if not (mission.reference_autorisation or "").strip():
            erreurs["authorization_ref"] = "Référence de l'autorisation obligatoire (art. 21)."
        if not mission.delegataire:
            erreurs["delegate"] = "Délégataire obligatoire (art. 21)."
    if erreurs:
        raise ValidationError(erreurs)


def controler_compte_rendu(cr, incidents, debut, soumission):
    """Dates du compte rendu, et champs exigés à la soumission."""
    erreurs, maintenant = {}, timezone.now()
    if cr.fin_effective:
        if cr.fin_effective <= debut:
            erreurs["actual_end_at"] = "La fin effective doit suivre le début effectif."
        elif cr.fin_effective > maintenant:
            erreurs["actual_end_at"] = "La fin effective ne peut pas être future."
    for i, incident in enumerate(incidents):
        if not debut <= incident["survenu_le"] <= maintenant:
            erreurs["incidents"] = f"Incident {i + 1} : date hors de la mission."
            break
    if soumission:
        if not cr.fin_effective:
            erreurs["actual_end_at"] = "Champ obligatoire."
        if not cr.objectifs:
            erreurs["objectives"] = "Champ obligatoire."
        elif cr.objectifs != Objectifs.ATTEINTS and not cr.objectifs_detail:
            erreurs["objectives_detail"] = "Précisez les objectifs non atteints."
        for champ, nom in (("resultat", "result"), ("observations", "observations")):
            if len(getattr(cr, champ)) < 10:
                erreurs[nom] = "10 caractères minimum."
    if erreurs:
        raise ValidationError(erreurs)
