from rest_framework import serializers

from .models import Commune, Province, Region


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
