"""Compte rendu et revue."""

from rest_framework.decorators import action

from .. import serializers as s
from ..services import comptes_rendus


class CompteRenduMixin:
    """Actions de `MissionViewSet`."""

    @action(detail=True, methods=["put"], url_path="compte-rendu")
    def compte_rendu(self, request, pk=None):
        soumission = request.query_params.get("submit") == "1"
        version = self.valider(s.VersionSerializer).get("version")
        champs = self.valider(s.CompteRenduSerializer)
        comptes_rendus.enregistrer(pk, champs, self.droits, soumission, version)
        self.journaliser("compte_rendu", soumission=soumission)
        return self._detail(pk)

    @action(detail=True, methods=["post"], url_path="compte-rendu/revue")
    def revue(self, request, pk=None):
        d = self.valider(s.RevueSerializer)
        comptes_rendus.examiner(pk, d["decision"], d["reason"], self.droits)
        self.journaliser("revue_compte_rendu", decision=d["decision"])
        return self._detail(pk)
