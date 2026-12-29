"""Affectation du personnel, des véhicules et du matériel."""

from rest_framework.decorators import action
from rest_framework.response import Response

from .. import serializers as s
from ..services import affectations


class AffectationsMixin:
    """Actions de `MissionViewSet`."""

    @action(detail=True)
    def disponibilites(self, request, pk=None):
        mission = self.get_object()
        self.droits.exiger("affecter", mission)
        return Response(affectations.disponibilites(mission, self.droits))

    @action(detail=True, methods=["post"])
    def personnel(self, request, pk=None):
        d = self.valider(s.AffectationAgentsSerializer)
        lignes = [(e["agent_id"], e["role"]) for e in d["entries"]]
        affectations.affecter_agents(pk, lignes, self.droits, d.get("version"))
        self.journaliser("affectation", agents=[a for a, _ in lignes])
        return self._detail(pk)

    @action(detail=True, methods=["patch", "delete"], url_path=r"personnel/(?P<agent>\d+)")
    def agent(self, request, pk=None, agent=None):
        if request.method == "DELETE":
            affectations.retirer_agent(pk, agent, self.droits)
        else:
            role = self.valider(s.FonctionSerializer)["role"]
            affectations.changer_fonction(pk, agent, role, self.droits)
        self.journaliser("affectation", agents=[int(agent)])
        return self._detail(pk)

    @action(detail=True, methods=["post"])
    def vehicules(self, request, pk=None):
        d = self.valider(s.AffectationVehiculesSerializer)
        affectations.affecter_vehicules(pk, d["vehicle_ids"], self.droits, d.get("version"))
        self.journaliser("affectation", vehicules=d["vehicle_ids"])
        return self._detail(pk)

    @action(detail=True, methods=["delete"], url_path=r"vehicules/(?P<vehicule>\d+)")
    def vehicule(self, request, pk=None, vehicule=None):
        affectations.retirer_vehicule(pk, vehicule, self.droits)
        self.journaliser("affectation", vehicules=[int(vehicule)])
        return self._detail(pk)

    @action(detail=True, methods=["put", "delete"], url_path=r"materiel/(?P<article>\d+)")
    def materiel(self, request, pk=None, article=None):
        if request.method == "DELETE":
            affectations.retirer_materiel(pk, article, self.droits)
        else:
            d = self.valider(s.MaterielSerializer)
            affectations.allouer_materiel(
                pk, int(article), d["planned"], d["assigned"], d["condition"], self.droits
            )
        self.journaliser("affectation", articles=[int(article)])
        return self._detail(pk)
