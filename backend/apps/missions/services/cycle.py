"""Cycle de vie : seule façon de changer le statut d'une mission (C11, RG-18 à RG-21)."""

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.documents.models import NatureDocument
from apps.missions.models import CompteRendu, ConsultationMinistre, Transition
from apps.missions.models.execution import (
    MOTIF_MINIMUM,
    ActionMission,
    StatutCompteRendu,
    TypeEvenement,
)
from apps.missions.models.mission import Fondement
from apps.missions.models.mission import StatutMission as S
from common.exceptions import Conflit

from .commun import ACTIFS, evenement, toucher, verrouiller

A = ActionMission
# action : (statuts de départ, statut d'arrivée, type d'événement)
TRANSITIONS = {
    A.SOUMETTRE: ({S.PLANIFIEE}, S.EN_ATTENTE, TypeEvenement.STATUT),
    A.VALIDER: ({S.EN_ATTENTE}, S.VALIDEE, TypeEvenement.VALIDATION),
    A.REFUSER: ({S.EN_ATTENTE}, S.PLANIFIEE, TypeEvenement.REFUS),
    A.DEMARRER: ({S.VALIDEE}, S.EN_COURS, TypeEvenement.STATUT),
    A.SUSPENDRE: ({S.EN_COURS}, S.SUSPENDUE, TypeEvenement.STATUT),
    A.REPRENDRE: ({S.SUSPENDUE}, S.EN_COURS, TypeEvenement.STATUT),
    A.CLOTURER: ({S.EN_COURS}, S.TERMINEE, TypeEvenement.STATUT),
    A.ANNULER: (ACTIFS, S.ANNULEE, TypeEvenement.STATUT),
    A.REGULARISER: ({S.EN_COURS}, S.EN_COURS, TypeEvenement.VALIDATION),
}
MOTIF_OBLIGATOIRE = {A.REFUSER, A.SUSPENDRE, A.ANNULER}


def a_regulariser(mission):
    """Vrai si la mission a démarré sans validation et n'est pas encore régularisée (C15)."""
    transitions = list(mission.transitions.all())
    return any(
        t.action == A.DEMARRER and t.statut_depart != S.VALIDEE for t in transitions
    ) and not any(t.action == A.REGULARISER for t in transitions)


def departs(mission, action):
    """L'urgence peut démarrer avant la validation (RG-09)."""
    urgence = mission.fondement_emploi == Fondement.URGENCE_GOUVERNEUR
    if action == A.DEMARRER and urgence:
        return {S.PLANIFIEE, S.EN_ATTENTE, S.VALIDEE}
    return TRANSITIONS[action][0]


def blocage(mission, action):
    """Condition métier non remplie, ou None."""
    urgence = mission.fondement_emploi == Fondement.URGENCE_GOUVERNEUR
    if action in (A.SOUMETTRE, A.DEMARRER) and urgence:
        if not ConsultationMinistre.objects.filter(mission=mission).exists():
            return "Enregistrez d'abord la consultation du ministre (art. 21)."
    if action == A.SOUMETTRE:
        if not any(d.nature == NatureDocument.ORDRE_MISSION for d in mission.documents.all()):
            return "Joignez l'ordre de mission avant de soumettre."
    if action == A.DEMARRER and not any(a.est_chef for a in mission.affectations_agents.all()):
        return "Désignez un chef de mission avant de démarrer."
    if action == A.REGULARISER and not a_regulariser(mission):
        return "Cette mission n'a pas à être régularisée."
    if action == A.CLOTURER:
        if a_regulariser(mission):
            return "Régularisez la mission d'urgence avant la clôture."
        cr = getattr(mission, "compte_rendu", None)
        if cr is None or cr.statut != StatutCompteRendu.VALIDE:
            return "Le compte rendu doit être validé avant la clôture."
    return None


def actions_possibles(mission, droits):
    """Actions permises par le statut et le rôle, avec leur éventuel blocage."""
    return [
        {"action": action.value, "label": action.label, "blocker": blocage(mission, action)}
        for action in TRANSITIONS
        if mission.statut in departs(mission, action)
        and droits.peut(action.value, mission)
        and (action != A.REGULARISER or a_regulariser(mission))
    ]


@transaction.atomic
def changer_statut(pk, action, motif, droits, version=None):
    mission = verrouiller(pk, droits, version)
    habilitation = droits.exiger(action, mission)
    action = A(action)
    _, arrivee, type_evenement = TRANSITIONS[action]
    if mission.statut not in departs(mission, action):
        raise Conflit(f"Action impossible depuis le statut « {mission.get_statut_display()} ».")
    if message := blocage(mission, action):
        raise Conflit(message)
    motif = motif.strip()
    if action in MOTIF_OBLIGATOIRE and len(motif) < MOTIF_MINIMUM:
        raise ValidationError(
            {"reason": f"Motif obligatoire ({MOTIF_MINIMUM} caractères minimum)."}
        )
    depart = S(mission.statut)
    Transition.objects.create(
        mission=mission,
        action=action,
        statut_depart=depart,
        statut_arrivee=arrivee,
        motif=motif or None,
        acteur=droits.user,
        habilitation=habilitation,
    )
    mission.statut = arrivee
    if action == A.DEMARRER:
        mission.debut_effectif = timezone.now()
        CompteRendu.objects.create(mission=mission)
        if depart != S.VALIDEE:
            type_evenement = TypeEvenement.URGENCE
    toucher(mission, droits.user)
    detail = (
        "Mission d'urgence régularisée"
        if action == A.REGULARISER
        else f"{depart.label} → {arrivee.label}"
    )
    evenement(
        mission, droits.user, type_evenement, detail + (f" — Motif : {motif}" if motif else "")
    )
    return mission
