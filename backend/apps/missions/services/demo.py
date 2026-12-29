"""Missions fictives de démonstration : une par statut ouvert, réparties sur trois unités.

Elles passent par les services habituels : numérotation, documents, affectations et cycle de vie.
"""

from datetime import timedelta

from django.conf import settings
from django.contrib.gis.geos import Point
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.db import transaction
from django.utils import timezone

from apps.documents import services as documents
from apps.documents.models import NatureDocument
from apps.missions.models import Mission
from apps.missions.permissions import Droits
from apps.referentiels.models import Fonction, Grade, TypeMission
from apps.structures.models import Agent, StructureFA
from apps.territoire.models import Commune

from . import affectations, cycle, missions

# (nom, latitude, longitude) : positions fictives, dans Agadir.
UNITES = (
    ("[FICTIF] Unité A", 30.4205, -9.5835),
    ("[FICTIF] Unité B", 30.4040, -9.5560),
    ("[FICTIF] Unité C", 30.4400, -9.5600),
)
# (unité, intitulé, type, latitude, longitude, actions)
MISSIONS = (
    (0, "Sécurité publique", "maintien_ordre", 30.4280, -9.5980, ()),
    (0, "Patrouille de quartier", "maintien_ordre", 30.4120, -9.5900, ("soumettre", "valider", "demarrer")),
    (1, "Aide à la population", "assistance_populations", 30.3960, -9.5650, ("soumettre",)),
    (1, "Patrouille de nuit", "maintien_ordre", 30.4080, -9.5400, ("soumettre", "valider")),
    (2, "Secours aux sinistrés", "assistance_populations", 30.4480, -9.5750, ("soumettre", "valider", "demarrer", "suspendre")),
)  # fmt: skip


@transaction.atomic
def creer_demo(user):
    """Crée les missions fictives. Refusé hors d'une base de démonstration."""
    if settings.DATA_ORIGIN != "demo":
        raise ValidationError("Données fictives réservées à DATA_ORIGIN=demo.")
    if Mission.objects.exists():
        return 0
    droits = Droits(user)
    commune = Commune.objects.get(nom="Agadir", province__code="09.001")
    chef = Fonction.objects.get(est_chef=True)
    grade = Grade.objects.first()
    unites = [
        StructureFA.objects.create(
            name=nom, type="unite_intervention", latitude=latitude, longitude=longitude, capacity=10
        )
        for nom, latitude, longitude in UNITES
    ]
    debut = timezone.now() + timedelta(hours=1)
    for i, (unite, intitule, type_, latitude, longitude, actions) in enumerate(MISSIONS, start=1):
        mission = missions.creer(
            {
                "intitule": f"[FICTIF] {intitule}",
                "type": TypeMission.objects.get(code=type_),
                "objectif": "Mission fictive de démonstration.",
                "autorite_demandeuse": "Autorité fictive",
                "reference_ordre": f"OM-DEMO/{i}",
                "commune": commune,
                "lieu": "Lieu fictif",
                "position": Point(longitude, latitude, srid=4326),
                "debut_prevu": debut,
                "fin_prevue": debut + timedelta(days=2),
                "structure": unites[unite],
                "chef_pressenti": "Chef fictif",
                "effectif_prevu": 4 + i,
            },
            droits,
        )
        if actions:
            ordre = ContentFile(b"%PDF-1.4\n%fictif\n%%EOF\n", name="ordre-fictif.pdf")
            documents.deposer(mission.pk, NatureDocument.ORDRE_MISSION, ordre, droits)
        if "demarrer" in actions:
            agent = Agent.objects.create(
                matricule=f"FICTIF-{i}", nom=f"Fictif{i}", prenom="Agent", grade=grade, structure=unites[unite]
            )
            affectations.affecter_agents(mission.pk, [(agent.pk, chef)], droits)
        for action in actions:
            cycle.changer_statut(mission.pk, action, "Motif fictif de démonstration", droits)
    return len(MISSIONS)
