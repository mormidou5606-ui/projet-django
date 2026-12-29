"""Compte rendu, incidents et revue."""

from rest_framework import serializers

from apps.documents.serializers import DocumentSerializer

from ..models import CompteRendu, Incident
from ..models.execution import NiveauIncident, Objectifs
from ..services.commun import nom_utilisateur
from .champs import ChoixVideField, DateVideField, texte_facultatif


class IncidentSerializer(serializers.ModelSerializer):
    at = serializers.DateTimeField(source="survenu_le")
    level = serializers.ChoiceField(source="niveau", choices=NiveauIncident.choices)
    text = serializers.CharField(source="description", max_length=1000)

    class Meta:
        model = Incident
        fields = ["at", "level", "text"]


class CompteRenduSerializer(serializers.ModelSerializer):
    status = serializers.CharField(source="statut", read_only=True)
    actual_end_at = DateVideField(source="fin_effective", required=False, allow_null=True)
    result = texte_facultatif("resultat")
    objectives = ChoixVideField(
        source="objectifs", choices=Objectifs.choices, required=False, allow_null=True
    )
    objectives_detail = texte_facultatif("objectifs_detail")
    observations = texte_facultatif()
    recommendations = texte_facultatif("recommandations")
    incidents = IncidentSerializer(many=True, required=False)
    attachments = DocumentSerializer(source="documents", many=True, read_only=True)
    submitted_at = serializers.DateTimeField(source="soumis_le", read_only=True)
    submitted_by = serializers.SerializerMethodField()
    reviewed_at = serializers.DateTimeField(source="revu_le", read_only=True)
    reviewed_by = serializers.SerializerMethodField()
    refusal_reason = serializers.CharField(source="motif_refus", read_only=True)

    class Meta:
        model = CompteRendu
        fields = [
            "status", "actual_end_at", "result", "objectives", "objectives_detail", "incidents",
            "observations", "recommendations", "attachments", "submitted_at", "submitted_by",
            "reviewed_at", "reviewed_by", "refusal_reason", "version",
        ]  # fmt: skip
        read_only_fields = ["version"]

    def get_submitted_by(self, cr):
        return nom_utilisateur(cr.soumis_par)

    def get_reviewed_by(self, cr):
        return nom_utilisateur(cr.revu_par)


class RevueSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["valider", "refuser"])
    reason = serializers.CharField(required=False, default="", allow_blank=True, max_length=400)
