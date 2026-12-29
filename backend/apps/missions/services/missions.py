"""Création, modification et suppression d'une mission."""

from datetime import timedelta

from django.db import connection, transaction
from django.db.models import Max
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.cartographie.models import ElementCarte
from apps.missions.models import BesoinMateriel, BesoinVehicule, ConsultationMinistre, Mission
from apps.missions.models.execution import TypeEvenement
from apps.missions.models.mission import DUREE_MAX, Fondement, StatutMission
from common.exceptions import Conflit

from . import affectations
from .commun import evenement, exiger_ouverte, toucher, verrouiller

VERROU_NUMEROTATION = 20260771
# Champs suivis dans l'historique (RG-31).
SUIVIS = {
    "intitule": "intitulé",
    "type": "type",
    "objectif": "objectif",
    "priorite": "priorité",
    "autorite_demandeuse": "autorité demandeuse",
    "reference_ordre": "référence de l'ordre",
    "fondement_emploi": "fondement d'emploi",
    "reference_autorisation": "référence de l'autorisation",
    "delegataire": "délégataire",
    "confidentialite": "confidentialité",
    "commune": "commune",
    "lieu": "lieu",
    "position": "position",
    "zone": "zone",
    "debut_prevu": "début",
    "fin_prevue": "fin",
    "structure": "unité",
    "chef_pressenti": "chef pressenti",
    "effectif_prevu": "effectif prévu",
    "equipement_autre": "autres équipements",
    "notes": "observations",
}


def province_de(structure):
    """Province de la structure, ou celle de son parent le plus proche."""
    vues = set()
    while structure and structure.pk not in vues:
        if structure.province_id:
            return structure.province_id
        vues.add(structure.pk)
        structure = structure.parent
    return None


def controler(mission, debut_change):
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


def _besoins(mission, vehicules, materiels):
    """Remplace les besoins fournis. Renvoie les libellés modifiés."""
    modifies = []
    if vehicules is not None:
        avant = {b.type_id: b.quantite for b in mission.besoins_vehicules.all()}
        apres = {t.pk: n for t, n in vehicules.items() if n}
        if avant != apres:
            mission.besoins_vehicules.all().delete()
            BesoinVehicule.objects.bulk_create(
                BesoinVehicule(mission=mission, type_id=t, quantite=n) for t, n in apres.items()
            )
            modifies.append("véhicules")
    if materiels is not None:
        avant = {b.article_id for b in mission.besoins_materiels.all()}
        apres = {a.pk for a in materiels}
        if avant != apres:
            mission.besoins_materiels.all().delete()
            BesoinMateriel.objects.bulk_create(
                BesoinMateriel(mission=mission, article_id=a) for a in apres
            )
            modifies.append("équipements")
    return modifies


def _elements(mission, elements):
    """Remplace les éléments 3D de la carte. Renvoie les libellés modifiés."""
    if elements is None:
        return []

    def cle(e):
        return (e.modele, e.grade_id, e.type_vehicule_id, e.position.coords, e.orientation)

    elements = [ElementCarte(mission=mission, **e) for e in elements]
    if [cle(e) for e in mission.elements.all()] == [cle(e) for e in elements]:
        return []
    mission.elements.all().delete()
    ElementCarte.objects.bulk_create(elements)
    return ["éléments 3D"]


def _appliquer(mission, champs):
    for nom, valeur in champs.items():
        setattr(mission, nom, valeur)


@transaction.atomic
def creer(champs, droits, vehicules=None, materiels=None, elements=None):
    mission = Mission(cree_par=droits.user)
    _appliquer(mission, {"lieu": champs["commune"].nom, **champs})
    droits.exiger("creer", mission)
    controler(mission, debut_change=True)
    mission.annee = timezone.localdate().year
    # Un seul numéro attribué à la fois par année, même en écriture simultanée.
    with connection.cursor() as curseur:
        curseur.execute(
            "SELECT pg_advisory_xact_lock(%s, %s)", [VERROU_NUMEROTATION, mission.annee]
        )
    dernier = Mission.objects.filter(annee=mission.annee).aggregate(n=Max("numero"))["n"]
    mission.numero = (dernier or 0) + 1
    mission.save()
    _besoins(mission, vehicules, materiels)
    _elements(mission, elements)
    evenement(mission, droits.user, TypeEvenement.CREATION, "Mission créée.")
    return mission


def _texte(valeur):
    return None if valeur is None else str(valeur)


@transaction.atomic
def modifier(
    pk, champs, droits, vehicules=None, materiels=None, elements=None, version=None
):
    mission = verrouiller(pk, droits, version)
    droits.exiger("modifier", mission)
    exiger_ouverte(mission)
    avant = {nom: getattr(mission, nom) for nom in SUIVIS}
    if "commune" in champs and mission.lieu == mission.commune.nom:
        # Lieu déduit de la commune : il la suit. Un lieu saisi à la main est conservé.
        champs = {"lieu": champs["commune"].nom, **champs}
    _appliquer(mission, champs)
    apres = {nom: getattr(mission, nom) for nom in SUIVIS}
    changes = {nom for nom in SUIVIS if avant[nom] != apres[nom]}
    if "fondement_emploi" in changes and mission.statut != StatutMission.PLANIFIEE:
        # Il détermine qui valide (RG-19) : le changer après soumission contournerait la validation.
        raise Conflit("Le fondement d'emploi n'est modifiable que sur une mission planifiée.")
    if "structure" in changes:
        droits.exiger("modifier", mission)
    if changes:
        controler(mission, debut_change="debut_prevu" in changes)
    if changes & {"debut_prevu", "fin_prevue"}:
        affectations.revalider(mission, droits)
    libelles = [SUIVIS[n] for n in SUIVIS if n in changes]
    libelles += _besoins(mission, vehicules, materiels)
    libelles += _elements(mission, elements)
    if libelles:
        toucher(mission, droits.user)
        evenement(
            mission,
            droits.user,
            TypeEvenement.MODIFICATION,
            f"Champs modifiés : {', '.join(libelles)}.",
            {n: [_texte(avant[n]), _texte(apres[n])] for n in sorted(changes)},
        )
    return mission


@transaction.atomic
def supprimer(pk, droits):
    """Suppression réservée à une mission planifiée jamais soumise (C13)."""
    mission = verrouiller(pk, droits)
    droits.exiger("supprimer", mission)
    if mission.statut != StatutMission.PLANIFIEE or mission.transitions.exists():
        raise Conflit("Mission déjà soumise : annulez-la au lieu de la supprimer.")
    fichiers = [d.fichier for d in mission.documents.all()]
    mission.delete()
    transaction.on_commit(lambda: [f.storage.delete(f.name) for f in fichiers])
    return mission.reference


@transaction.atomic
def consulter_ministre(pk, champs, droits):
    """Enregistre la consultation immédiate du ministre (RG-09)."""
    mission = verrouiller(pk, droits)
    droits.exiger("modifier", mission)
    exiger_ouverte(mission)
    if mission.fondement_emploi != Fondement.URGENCE_GOUVERNEUR:
        raise Conflit("La consultation du ministre concerne les missions d'urgence.")
    if ConsultationMinistre.objects.filter(mission=mission).exists():
        raise Conflit("Consultation déjà enregistrée.")
    if champs["consulte_le"] > timezone.now() + timedelta(minutes=1):
        raise ValidationError({"consulte_le": "La date ne peut pas être future."})
    consultation = ConsultationMinistre.objects.create(
        mission=mission, saisi_par=droits.user, **champs
    )
    toucher(mission, droits.user)
    evenement(
        mission, droits.user, TypeEvenement.URGENCE, "Consultation du ministre enregistrée."
    )
    return consultation
