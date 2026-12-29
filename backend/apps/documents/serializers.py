"""Format d'échange des pièces jointes."""

from rest_framework import serializers

from .models import Document, NatureDocument


class DocumentSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="nom_original")
    type = serializers.CharField(source="type_mime")
    size = serializers.IntegerField(source="taille")
    url = serializers.SerializerMethodField()

    class Meta:
        model = Document
        fields = ["id", "nature", "name", "type", "size", "url", "depose_le"]

    def get_url(self, document):
        return f"/api/missions/{document.mission_id}/documents/{document.pk}/"


class DepotSerializer(serializers.Serializer):
    nature = serializers.ChoiceField(choices=NatureDocument.choices)
    fichier = serializers.FileField(max_length=255, allow_empty_file=True)
