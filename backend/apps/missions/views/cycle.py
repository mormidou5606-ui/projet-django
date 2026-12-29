"""Cycle de vie : transitions et consultation du ministre."""

from rest_framework import status
from rest_framework.decorators import action

from .. import serializers as s
from ..services import cycle
from ..services import missions as service


class CycleMixin:
    """Actions de `MissionViewSet`."""

    @action(detail=True, methods=["post"])
    def transitions(self, request, pk=None):
        d = self.valider(s.TransitionSerializer)
        cycle.changer_statut(pk, d["action"], d["reason"], self.droits, d.get("version"))
        self.journaliser("transition", transition=d["action"])
        return self._detail(pk)

    @action(detail=True, methods=["post"], url_path="consultation-ministre")
    def consultation(self, request, pk=None):
        service.consulter_ministre(pk, self.valider(s.ConsultationSerializer), self.droits)
        self.journaliser("consultation_ministre")
        return self._detail(pk, status.HTTP_201_CREATED)
