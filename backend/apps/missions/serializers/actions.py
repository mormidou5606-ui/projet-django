"""Corps des actions : transitions, consultation et affectations."""

from rest_framework import serializers

from ..models import ConsultationMinistre
from ..models.execution import ActionMission
from ..models.mission import EtatMateriel
from ..services.affectations import QUANTITE_MAX
from .champs import FonctionField


class ConsultationSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConsultationMinistre
        fields = ["consulte_le", "moyen", "interlocuteur", "observations", "saisi_le"]
        read_only_fields = ["saisi_le"]


class VersionSerializer(serializers.Serializer):
    version = serializers.IntegerField(required=False)


class TransitionSerializer(VersionSerializer):
    action = serializers.ChoiceField(choices=ActionMission.choices)
    reason = serializers.CharField(required=False, default="", allow_blank=True, max_length=400)


class LigneAgentSerializer(serializers.Serializer):
    agent_id = serializers.IntegerField()
    role = FonctionField()


class AffectationAgentsSerializer(VersionSerializer):
    entries = LigneAgentSerializer(many=True, allow_empty=False)


class FonctionSerializer(serializers.Serializer):
    role = FonctionField()


class AffectationVehiculesSerializer(VersionSerializer):
    vehicle_ids = serializers.ListField(child=serializers.IntegerField(), allow_empty=False)


class MaterielSerializer(serializers.Serializer):
    planned = serializers.IntegerField(min_value=1, max_value=QUANTITE_MAX)
    assigned = serializers.IntegerField(min_value=0, max_value=QUANTITE_MAX)
    condition = serializers.ChoiceField(choices=EtatMateriel.choices)
