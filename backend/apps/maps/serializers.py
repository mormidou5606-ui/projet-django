from django.core.exceptions import ValidationError as ErreurModele
from rest_framework import serializers
from rest_framework.fields import get_error_detail

from apps.territoire.models import Commune, Province, Region
from common.geo import LocatedSerializer

from . import services
from .models import CategoriePoi, PointInteret, StatutPoi


class PointInteretSerializer(LocatedSerializer):
    categorie_display = serializers.CharField(source="get_categorie_display", read_only=True)
    statut_display = serializers.CharField(source="get_statut_display", read_only=True)
    region_nom = serializers.CharField(source="region.nom", default="", read_only=True)
    province_nom = serializers.CharField(source="province.nom", default="", read_only=True)
    commune_nom = serializers.CharField(source="commune.nom", default="", read_only=True)

    class Meta:
        model = PointInteret
        fields = [
            "id",
            "identifiant",
            "nom",
            "categorie",
            "categorie_display",
            "region",
            "region_nom",
            "province",
            "province_nom",
            "commune",
            "commune_nom",
            "latitude",
            "longitude",
            "description",
            "source",
            "source_url",
            "statut",
            "statut_display",
            "date_verification",
            "est_demo",
            "actif",
            "cree_le",
            "modifie_le",
        ]
        read_only_fields = ["est_demo", "actif", "cree_le", "modifie_le"]

    def validate_identifiant(self, value):
        if self.instance and value != self.instance.identifiant:
            raise serializers.ValidationError("L'identifiant ne peut pas être modifié.")
        return value

    def _enregistrer(self, poi, champs):
        try:
            return services.modifier(poi, champs, self.context["request"].user)
        except ErreurModele as erreur:
            raise serializers.ValidationError(get_error_detail(erreur)) from erreur

    def create(self, validated_data):
        return self._enregistrer(PointInteret(), validated_data)

    def update(self, instance, validated_data):
        return self._enregistrer(instance, validated_data)


class FiltrePoiSerializer(serializers.Serializer):
    """Paramètres de requête de la liste et de l'export GeoJSON."""

    region = serializers.IntegerField(required=False)
    province = serializers.IntegerField(required=False)
    commune = serializers.IntegerField(required=False)
    categorie = serializers.MultipleChoiceField(choices=CategoriePoi.choices, required=False)
    statut = serializers.ChoiceField(choices=StatutPoi.choices, required=False)
    archives = serializers.BooleanField(required=False, default=False)
    bbox = serializers.CharField(required=False, help_text="ouest,sud,est,nord")

    def validate_bbox(self, value):
        try:
            ouest, sud, est, nord = (float(v) for v in value.split(","))
        except ValueError:
            raise serializers.ValidationError("Format attendu : ouest,sud,est,nord.") from None
        if not (-180 <= ouest < est <= 180 and -90 <= sud < nord <= 90):
            raise serializers.ValidationError("Emprise WGS84 invalide.")
        return ouest, sud, est, nord


class ImportSerializer(serializers.Serializer):
    fichier = serializers.FileField(allow_empty_file=True)
    confirmer = serializers.BooleanField(default=False)
    empreinte = serializers.CharField(max_length=64, default="", allow_blank=True)
    ignorer_invalides = serializers.BooleanField(default=False)


class FiltreTerritoireSerializer(serializers.Serializer):
    region = serializers.IntegerField(required=False)
    province = serializers.IntegerField(required=False)


class RegionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Region
        fields = ["id", "code", "nom"]


class ProvinceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Province
        fields = ["id", "code", "nom", "region"]


class CommuneSerializer(serializers.ModelSerializer):
    class Meta:
        model = Commune
        fields = ["id", "nom", "province"]
