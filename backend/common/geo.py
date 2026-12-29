"""Shared geographic constraints for DRF writes."""

import json
from functools import lru_cache

from django.conf import settings
from rest_framework import serializers
from shapely.geometry import Point, shape
from shapely.prepared import prep


@lru_cache(maxsize=1)
def boundaries():
    path = settings.BASE_DIR.parent / "frontend/src/features/cartographie/data/morocco_regions.json"
    return [
        (f["properties"]["shapeISO"], prep(shape(f["geometry"])))
        for f in json.loads(path.read_text(encoding="utf8"))["features"]
    ]


@lru_cache(maxsize=8192)
def locate(lat, lon):
    """ISO code of the Moroccan region containing the point, or "?"."""
    if lat is not None and lon is not None:
        point = Point(lon, lat)
        for code, polygon in boundaries():
            if polygon.covers(point):
                return code
    return "?"


class LocatedSerializer(serializers.ModelSerializer):
    latitude = serializers.FloatField(
        min_value=-90, max_value=90, allow_null=True, required=False
    )
    longitude = serializers.FloatField(
        min_value=-180, max_value=180, allow_null=True, required=False
    )

    def validate(self, attrs):
        attrs = super().validate(attrs)
        for name, limit in (("latitude", 90), ("longitude", 180)):
            value = attrs.get(name)
            if value is not None and not -limit <= value <= limit:
                raise serializers.ValidationError({name: "Coordonnée WGS84 invalide."})
        lat = attrs.get("latitude", getattr(self.instance, "latitude", None))
        lon = attrs.get("longitude", getattr(self.instance, "longitude", None))
        if (lat is None) != (lon is None):
            raise serializers.ValidationError({"latitude": "Renseigner les deux coordonnées ou les laisser vides."})
        if lat is not None and locate(lat, lon) == "?":
            raise serializers.ValidationError({"latitude": "Point hors des 12 régions du référentiel marocain."})
        return attrs
