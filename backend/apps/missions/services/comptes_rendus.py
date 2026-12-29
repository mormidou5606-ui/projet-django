"""Compte rendu de mission : brouillon, soumission et revue (RG-23, C14)."""

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from common.exceptions import Conflit
from apps.missions.models import CompteRendu, Incident
from apps.missions.models.execution import (
    MOTIF_MINIMUM,
    Objectifs,
    StatutCompteRendu,
    TypeEvenement,
)
from apps.missions.models.mission import StatutMission

from .commun import evenement, exiger_ouverte, verifier_version, verrouiller

MODIFIABLES = {StatutCompteRendu.BROUILLON, StatutCompteRendu.REFUSE}


def modifiable(mission, compte_rendu):
    return (
        mission.statut in (StatutMission.EN_COURS, StatutMission.SUSPENDUE)
        and compte_rendu is not None
        and compte_rendu.statut in MODIFIABLES
    )


def verrouiller_compte_rendu(mission):
    cr = CompteRendu.objects.select_for_update().filter(mission=mission).first()
    if cr is None:
        raise Conflit("Le compte rendu sera disponible une fois la mission démarrée.")
    return cr


def controler(cr, incidents, debut, soumission):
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


@transaction.atomic
def enregistrer(pk, champs, droits, soumission=False, version=None):
    mission = verrouiller(pk, droits)
    droits.exiger("soumettre_cr" if soumission else "rediger", mission)
    cr = verrouiller_compte_rendu(mission)
    verifier_version(cr, version)
    if not modifiable(mission, cr):
        raise Conflit("Compte rendu verrouillé : déjà soumis, validé ou mission fermée.")
    champs = dict(champs)
    incidents = champs.pop("incidents", None)
    for nom, valeur in champs.items():
        setattr(cr, nom, valeur)
    a_controler = (
        incidents if incidents is not None else list(cr.incidents.values("survenu_le"))
    )
    controler(cr, a_controler, mission.debut_effectif, soumission)
    if incidents is not None:
        cr.incidents.all().delete()
        Incident.objects.bulk_create(
            Incident(compte_rendu=cr, ordre=i, **x) for i, x in enumerate(incidents)
        )
    cr.redige_par = droits.user
    cr.statut = StatutCompteRendu.BROUILLON
    if soumission:
        cr.statut = StatutCompteRendu.SOUMIS
        cr.soumis_par, cr.soumis_le = droits.user, timezone.now()
    cr.version += 1
    cr.save()
    evenement(
        mission,
        droits.user,
        TypeEvenement.COMPTE_RENDU,
        "Compte rendu soumis pour validation hiérarchique."
        if soumission
        else "Brouillon du compte rendu enregistré.",
    )
    return cr


@transaction.atomic
def examiner(pk, decision, motif, droits):
    mission = verrouiller(pk, droits)
    droits.exiger("revue", mission)
    exiger_ouverte(mission)
    cr = verrouiller_compte_rendu(mission)
    if cr.statut != StatutCompteRendu.SOUMIS:
        raise Conflit("Aucun compte rendu en attente de validation.")
    motif, valide = motif.strip(), decision == "valider"
    if not valide and len(motif) < MOTIF_MINIMUM:
        raise ValidationError(
            {"reason": f"Motif de refus obligatoire ({MOTIF_MINIMUM} caractères minimum)."}
        )
    cr.statut = StatutCompteRendu.VALIDE if valide else StatutCompteRendu.REFUSE
    cr.motif_refus = None if valide else motif
    cr.revu_par, cr.revu_le = droits.user, timezone.now()
    cr.version += 1
    cr.save()
    evenement(
        mission,
        droits.user,
        TypeEvenement.VALIDATION if valide else TypeEvenement.REFUS,
        "Compte rendu validé." if valide else f"Compte rendu refusé — Motif : {motif}",
    )
    return cr
