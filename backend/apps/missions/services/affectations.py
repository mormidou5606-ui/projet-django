"""Affectation du personnel, des véhicules et du matériel (C2 à C5, RG-24 à RG-28)."""

from django.db import transaction
from django.db.models import Q, Count, Sum
from rest_framework.exceptions import NotFound, ValidationError

from apps.missions.models import (
    AffectationAgent,
    AffectationVehicule,
    Agent,
    AllocationMateriel,
    Vehicule,
)
from apps.missions.models.execution import TypeEvenement
from apps.missions.models.mission import StatutMission
from apps.missions.models.ressources import EtatVehicule, PositionStatutaire
from apps.referentiels.models import ArticleMateriel, Fonction, TypeVehicule
from apps.referentiels.services import FONCTION_ADJOINT
from common.exceptions import Conflit

from .commun import evenement, exiger_ouverte, missions_concurrentes, toucher, verrouiller

QUANTITE_MAX = 9999


def nom_agent(agent):
    return f"{agent.grade.libelle} {agent.prenom} {agent.nom}"


def agents_visibles(droits):
    agents = Agent.objects.select_related("grade", "structure")
    return droits.dans_perimetre(agents, "interne")


def vehicules_visibles(droits):
    """Véhicules du périmètre, et ceux des unités de soutien (RG-11)."""
    vehicules = Vehicule.objects.select_related("type", "structure", "conducteur__grade")
    structures = droits.structures("interne")
    if structures is None:
        return vehicules
    if not structures:
        return vehicules.none()
    return vehicules.filter(Q(structure__in=structures) | Q(structure__type="unite_soutien"))


def _occupations(modele, champ, mission):
    """{ressource: (id, référence) de la mission concurrente}."""
    lignes = modele.objects.filter(mission__in=missions_concurrentes(mission)).values_list(
        champ, "mission_id", "mission__reference"
    )
    return {ressource: (pk, reference) for ressource, pk, reference in lignes}


def _engagee(occupation, droits):
    """Référence de la mission concurrente, seulement si l'utilisateur peut la voir."""
    pk, reference = occupation
    return reference if droits.missions().filter(pk=pk).exists() else "une autre mission"


def _stock_disponible(mission, article):
    utilise = AllocationMateriel.objects.filter(
        article=article, mission__in=missions_concurrentes(mission)
    ).aggregate(n=Sum("quantite_affectee"))["n"]
    return max(0, article.stock_total - (utilise or 0))


def _verrouiller_ressources(modele, ids):
    """Verrou dans un ordre fixe : deux affectations simultanées se suivent."""
    return {o.pk: o for o in modele.objects.select_for_update().filter(pk__in=ids).order_by("pk")}


def _preparer(pk, droits, version=None):
    mission = verrouiller(pk, droits, version)
    droits.exiger("affecter", mission)
    exiger_ouverte(mission)
    return mission


def _conclure(mission, droits, detail, type_=TypeEvenement.AFFECTATION):
    toucher(mission, droits.user)
    evenement(mission, droits.user, type_, detail)
    return mission


def _sans_doublon(ids, message):
    if len(set(ids)) != len(ids):
        raise ValidationError(message)


def _retrograder_chef(mission):
    """L'ancien chef devient adjoint : une mission n'a qu'un chef (C3)."""
    ancien = mission.affectations_agents.filter(est_chef=True).first()
    if ancien:
        ancien.fonction = Fonction.objects.get(code=FONCTION_ADJOINT)
        ancien.save(update_fields=["fonction"])


@transaction.atomic
def affecter_agents(pk, lignes, droits, version=None):
    """`lignes` : [(agent_id, fonction)]."""
    mission = _preparer(pk, droits, version)
    ids = [a for a, _ in lignes]
    _sans_doublon(ids, "Agent sélectionné plusieurs fois.")
    if sum(f.est_chef for _, f in lignes) > 1:
        raise ValidationError("Une mission n'a qu'un seul chef.")
    if agents_visibles(droits).filter(pk__in=ids).count() != len(ids):
        raise ValidationError("Agent inconnu ou hors de votre périmètre.")
    agents = _verrouiller_ressources(Agent, ids)
    if mission.affectations_agents.filter(agent__in=ids).exists():
        raise Conflit("Agent déjà affecté à cette mission.")
    occupes = _occupations(AffectationAgent, "agent_id", mission)
    for agent in agents.values():
        if not agent.actif or agent.position != PositionStatutaire.ACTIVITE:
            raise Conflit(f"{agent.nom} {agent.prenom} n'est pas en activité (art. 29).")
        if agent.pk in occupes:
            raise Conflit(
                f"{agent.nom} {agent.prenom} indisponible : engagé sur "
                f"{_engagee(occupes[agent.pk], droits)}."
            )
    plafond = mission.effectif_prevu
    if plafond and mission.affectations_agents.count() + len(ids) > plafond:
        raise Conflit(f"Effectif prévu dépassé ({plafond}).")
    if any(f.est_chef for _, f in lignes):
        _retrograder_chef(mission)
    for agent_id, fonction in lignes:
        AffectationAgent.objects.create(
            mission=mission, agent=agents[agent_id], fonction=fonction, affecte_par=droits.user
        )
    noms = ", ".join(nom_agent(agents[i]) for i in ids)
    return _conclure(mission, droits, f"Personnel affecté : {noms}.")


def _affectation(mission, agent_id):
    ligne = mission.affectations_agents.filter(agent=agent_id).select_related("agent__grade").first()
    if ligne is None:
        raise NotFound("Affectation introuvable.")
    return ligne


@transaction.atomic
def changer_fonction(pk, agent_id, fonction, droits):
    mission = _preparer(pk, droits)
    ligne = _affectation(mission, agent_id)
    if ligne.fonction_id == fonction.pk:
        return mission
    if fonction.est_chef:
        _retrograder_chef(mission)
    ligne.fonction = fonction
    ligne.save(update_fields=["fonction"])
    return _conclure(
        mission, droits, f"Fonction modifiée : {nom_agent(ligne.agent)} → {fonction.libelle}."
    )


@transaction.atomic
def retirer_agent(pk, agent_id, droits):
    mission = _preparer(pk, droits)
    ligne = _affectation(mission, agent_id)
    ligne.delete()
    return _conclure(
        mission, droits, f"Personnel retiré : {nom_agent(ligne.agent)}.", TypeEvenement.RETRAIT
    )


@transaction.atomic
def affecter_vehicules(pk, ids, droits, version=None):
    mission = _preparer(pk, droits, version)
    _sans_doublon(ids, "Véhicule sélectionné plusieurs fois.")
    if vehicules_visibles(droits).filter(pk__in=ids).count() != len(ids):
        raise ValidationError("Véhicule inconnu ou hors de votre périmètre.")
    vehicules = _verrouiller_ressources(Vehicule, ids)
    if mission.affectations_vehicules.filter(vehicule__in=ids).exists():
        raise Conflit("Véhicule déjà affecté à cette mission.")
    occupes = _occupations(AffectationVehicule, "vehicule_id", mission)
    for v in vehicules.values():
        if not v.actif or v.etat != EtatVehicule.DISPONIBLE:
            raise Conflit(f"Véhicule {v.immatriculation} : {v.get_etat_display().lower()}.")
        if v.pk in occupes:
            raise Conflit(
                f"Véhicule {v.immatriculation} indisponible : engagé sur "
                f"{_engagee(occupes[v.pk], droits)}."
            )
    AffectationVehicule.objects.bulk_create(
        AffectationVehicule(mission=mission, vehicule_id=i, affecte_par=droits.user) for i in ids
    )
    plaques = ", ".join(vehicules[i].immatriculation for i in ids)
    return _conclure(mission, droits, f"Véhicule(s) affecté(s) : {plaques}.")


@transaction.atomic
def retirer_vehicule(pk, vehicule_id, droits):
    mission = _preparer(pk, droits)
    ligne = mission.affectations_vehicules.filter(vehicule=vehicule_id).first()
    if ligne is None:
        raise NotFound("Affectation introuvable.")
    plaque = ligne.vehicule.immatriculation
    ligne.delete()
    return _conclure(mission, droits, f"Véhicule retiré : {plaque}.", TypeEvenement.RETRAIT)


@transaction.atomic
def allouer_materiel(pk, article_id, prevue, affectee, etat, droits):
    mission = _preparer(pk, droits)
    if affectee > prevue:
        raise ValidationError({"assigned": "La quantité affectée dépasse la quantité prévue."})
    article = _verrouiller_ressources(ArticleMateriel, [article_id]).get(article_id)
    if article is None:
        raise NotFound("Article inconnu.")
    ligne = mission.allocations_materiel.filter(article=article).first()
    if not article.actif and ligne is None:
        raise Conflit("Article désactivé.")
    disponible = _stock_disponible(mission, article)
    if affectee > disponible:
        raise Conflit(f"Stock insuffisant : {disponible} disponible(s) sur la période.")
    verbe = "modifié" if ligne else "affecté"
    ligne = ligne or AllocationMateriel(mission=mission, article=article)
    ligne.quantite_prevue, ligne.quantite_affectee, ligne.etat = prevue, affectee, etat
    ligne.affecte_par = droits.user
    ligne.save()
    return _conclure(
        mission, droits, f"Matériel {verbe} : {article.designation} ({affectee}/{prevue})."
    )


@transaction.atomic
def retirer_materiel(pk, article_id, droits):
    mission = _preparer(pk, droits)
    ligne = mission.allocations_materiel.filter(article=article_id).select_related("article").first()
    if ligne is None:
        raise NotFound("Affectation introuvable.")
    ligne.delete()
    return _conclure(
        mission, droits, f"Matériel retiré : {ligne.article.designation}.", TypeEvenement.RETRAIT
    )


def revalider(mission, droits):
    """Revérifie les conflits après un changement de dates (RG-26)."""
    for modele, ressource, champ, nom in (
        (AffectationAgent, Agent, "agent_id", lambda a: f"{a.nom} {a.prenom}"),
        (AffectationVehicule, Vehicule, "vehicule_id", lambda v: v.immatriculation),
    ):
        ids = modele.objects.filter(mission=mission).values_list(champ, flat=True)
        ressources = _verrouiller_ressources(ressource, list(ids))
        occupes = _occupations(modele, champ, mission)
        for pk in ressources:
            if pk in occupes:
                raise Conflit(
                    f"Dates impossibles : {nom(ressources[pk])} est engagé sur "
                    f"{_engagee(occupes[pk], droits)}."
                )
    lignes = {a.article_id: a.quantite_affectee for a in mission.allocations_materiel.all()}
    for pk, article in _verrouiller_ressources(ArticleMateriel, list(lignes)).items():
        if lignes[pk] > _stock_disponible(mission, article):
            raise Conflit(f"Dates impossibles : stock insuffisant de {article.designation}.")


def parc(droits):
    """Types de véhicule, avec le parc visible : total et véhicules libres en ce moment."""
    total = Q(pk__in=vehicules_visibles(droits).filter(actif=True).values("pk"))
    engages = AffectationVehicule.objects.filter(
        mission__statut__in=(StatutMission.EN_COURS, StatutMission.SUSPENDUE)
    )
    compte = {
        ligne["type"]: ligne
        for ligne in Vehicule.objects.filter(total)
        .order_by()
        .values("type")
        .annotate(
            total=Count("pk"),
            disponibles=Count(
                "pk",
                filter=Q(etat=EtatVehicule.DISPONIBLE) & ~Q(pk__in=engages.values("vehicule")),
            ),
        )
    }
    return [
        {
            "code": t.code,
            "libelle": t.libelle,
            "modele": t.modele_3d,
            "total": compte.get(t.pk, {}).get("total", 0),
            "disponibles": compte.get(t.pk, {}).get("disponibles", 0),
        }
        for t in TypeVehicule.objects.all()
    ]


def disponibilites(mission, droits):
    """État de chaque ressource visible pour la période de la mission."""
    visibles = set(droits.missions().values_list("pk", flat=True).filter(
        pk__in=missions_concurrentes(mission).values("pk")
    ))

    def etat(pk, miennes, occupes, indisponible):
        if pk in miennes:
            return {"state": "assigned"}
        if indisponible:
            return {"state": indisponible}
        if pk in occupes:
            mission_id, reference = occupes[pk]
            return {"state": "busy", "ref": reference if mission_id in visibles else None}
        return {"state": "free"}

    agents_pris = _occupations(AffectationAgent, "agent_id", mission)
    vehicules_pris = _occupations(AffectationVehicule, "vehicule_id", mission)
    mes_agents = set(mission.affectations_agents.values_list("agent_id", flat=True))
    mes_vehicules = set(mission.affectations_vehicules.values_list("vehicule_id", flat=True))
    utilise = dict(
        AllocationMateriel.objects.filter(mission__in=missions_concurrentes(mission))
        .values_list("article_id")
        .annotate(n=Sum("quantite_affectee"))
    )
    return {
        "personnel": {
            a.pk: etat(
                a.pk,
                mes_agents,
                agents_pris,
                None if a.position == PositionStatutaire.ACTIVITE else "inactive",
            )
            for a in agents_visibles(droits).filter(actif=True)
        },
        "vehicles": {
            v.pk: etat(
                v.pk,
                mes_vehicules,
                vehicules_pris,
                None if v.etat == EtatVehicule.DISPONIBLE else v.etat,
            )
            for v in vehicules_visibles(droits).filter(actif=True)
        },
        "materials": {
            a.pk: max(0, a.stock_total - utilise.get(a.pk, 0))
            for a in ArticleMateriel.objects.filter(actif=True)
        },
    }
