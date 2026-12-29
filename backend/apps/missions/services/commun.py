"""Outils partagés : verrou, version, historique et états."""

from rest_framework.exceptions import NotFound

from apps.missions.models import EvenementMission, Mission
from apps.missions.models.mission import StatutMission
from common.exceptions import Conflit

FERMES = {StatutMission.TERMINEE, StatutMission.ANNULEE}
ACTIFS = set(StatutMission.values) - FERMES


def verrouiller(pk, droits, version=None):
    """Mission visible, verrouillée jusqu'à la fin de la transaction."""
    if not droits.missions().filter(pk=pk).exists():
        raise NotFound("Mission introuvable.")
    mission = Mission.objects.select_for_update().get(pk=pk)
    verifier_version(mission, version)
    return mission


def verifier_version(objet, version):
    if version is not None and version != objet.version:
        raise Conflit("Modifié entre-temps par un autre utilisateur. Rechargez la page.")


def exiger_ouverte(mission):
    if mission.statut in FERMES:
        raise Conflit("Mission terminée ou annulée : lecture seule.")


def toucher(mission, user):
    """Marque la mission comme modifiée (verrou optimiste)."""
    mission.modifie_par = user
    mission.version += 1
    mission.save()


def evenement(mission, user, type_, detail, donnees=None):
    detail = detail if len(detail) <= 500 else detail[:499] + "…"
    return EvenementMission.objects.create(
        mission=mission, acteur=user, type=type_, detail=detail, donnees=donnees or {}
    )


def nom_utilisateur(user):
    return (user.get_full_name() or user.username) if user else ""


def missions_concurrentes(mission):
    """Autres missions actives dont la période chevauche celle-ci (C4)."""
    return Mission.objects.filter(
        statut__in=ACTIFS,
        debut_prevu__lt=mission.fin_prevue,
        fin_prevue__gt=mission.debut_prevu,
    ).exclude(pk=mission.pk).order_by()

