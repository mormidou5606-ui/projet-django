"""Filtres de la liste, identiques à ceux du frontend."""

from django.db import models
from rest_framework import serializers

from ..models.execution import StatutCompteRendu
from ..models.mission import StatutMission as S


GROUPES = {
    "preparation": models.Q(statut__in=[S.PLANIFIEE, S.EN_ATTENTE, S.VALIDEE]),
    "a_valider": models.Q(statut=S.EN_ATTENTE)
    | models.Q(compte_rendu__statut=StatutCompteRendu.SOUMIS),
    "en_cours": models.Q(statut__in=[S.EN_COURS, S.SUSPENDUE]),
    "terminee": models.Q(statut=S.TERMINEE),
}


# Filtre de la carte du monde, absent des statistiques : ni close ni annulée.
FILTRES_GROUPE = {**GROUPES, "ouverte": ~models.Q(statut__in=[S.TERMINEE, S.ANNULEE])}


class FiltreMissionSerializer(serializers.Serializer):
    """Paramètres de la liste, identiques aux filtres du frontend."""

    type = serializers.CharField(required=False)
    status = serializers.ChoiceField(choices=S.choices, required=False)
    group = serializers.ChoiceField(choices=list(FILTRES_GROUPE), required=False)
    unit = serializers.IntegerField(required=False)
    to = serializers.DateField(required=False)
    archives = serializers.BooleanField(required=False, default=False)

    def get_fields(self):
        # `from` est un mot réservé de Python.
        return {**super().get_fields(), "from": serializers.DateField(required=False)}
