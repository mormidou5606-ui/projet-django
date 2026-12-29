"""Champs de saisie propres aux missions."""

from math import isfinite

from django.contrib.gis.geos import Polygon
from rest_framework import serializers

from apps.referentiels.models import ArticleMateriel, Fonction, TypeVehicule
from common.geo import locate


class QuantitesField(serializers.Field):
    """Besoins en véhicules : {code du type: quantité de 0 à 50}."""

    default_error_messages = {
        "format": "Format attendu : un objet associant un type de véhicule à une quantité.",
        "type": "Type de véhicule inconnu : {code}.",
        "quantite": "Quantité de 0 à 50.",
    }

    def to_internal_value(self, data):
        if not isinstance(data, dict):
            self.fail("format")
        types = {t.code: t for t in TypeVehicule.objects.filter(code__in=data)}
        quantites = {}
        for code, valeur in data.items():
            if code not in types:
                self.fail("type", code=code)
            # Un champ vide du formulaire vaut zéro.
            valeur = 0 if valeur in ("", None) else valeur
            if isinstance(valeur, bool) or not str(valeur).isascii() or not str(valeur).isdigit():
                self.fail("quantite")
            if int(valeur) > 50:
                self.fail("quantite")
            quantites[types[code]] = int(valeur)
        return quantites

    def to_representation(self, besoins):
        return {b.type.code: b.quantite for b in besoins.all()}


class EquipementField(serializers.SlugRelatedField):
    def __init__(self, **kwargs):
        kwargs.setdefault("queryset", ArticleMateriel.objects.filter(actif=True))
        super().__init__(slug_field="designation", **kwargs)

    def to_representation(self, besoin):
        return besoin.article.designation


class ZoneField(serializers.Field):
    """Zone tracée à la main : liste de points [longitude, latitude], sans répéter le premier."""

    default_error_messages = {
        "format": "Format attendu : une liste de points [longitude, latitude].",
        "nombre": "La zone doit avoir de 3 à 100 points.",
        "maroc": "Zone hors des 12 régions du référentiel marocain.",
        "croisement": "Les côtés de la zone se croisent.",
    }

    def to_internal_value(self, data):
        if not isinstance(data, list):
            self.fail("format")
        if not 3 <= len(data) <= 100:
            self.fail("nombre")
        for point in data:
            if not isinstance(point, list) or len(point) != 2:
                self.fail("format")
            if any(type(n) not in (int, float) or not isfinite(n) for n in point):
                self.fail("format")
            if locate(point[1], point[0]) == "?":
                self.fail("maroc")
        zone = Polygon([*data, data[0]], srid=4326)
        if not zone.valid or not zone.area:
            self.fail("croisement")
        return zone

    def to_representation(self, zone):
        return [list(point) for point in zone.exterior_ring.coords[:-1]]


def texte_facultatif(source=None):
    options = {"source": source} if source else {}
    return serializers.CharField(max_length=2000, required=False, allow_blank=True, **options)


class DateVideField(serializers.DateTimeField):
    """Le formulaire envoie une chaîne vide pour une date non saisie."""

    def run_validation(self, data=serializers.empty):
        return super().run_validation(None if data == "" else data)


class ChoixVideField(serializers.ChoiceField):
    def run_validation(self, data=serializers.empty):
        return super().run_validation(None if data == "" else data)


class FonctionField(serializers.SlugRelatedField):
    def __init__(self, **kwargs):
        super().__init__(slug_field="libelle", queryset=Fonction.objects.all(), **kwargs)
