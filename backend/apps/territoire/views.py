from rest_framework import viewsets
from rest_framework.filters import SearchFilter

from .models import Commune, Province, Region
from .serializers import (
    CommuneSerializer,
    FiltreTerritoireSerializer,
    ProvinceSerializer,
    RegionSerializer,
)


class TerritoireViewSet(viewsets.ReadOnlyModelViewSet):
    filter_backends = [SearchFilter]
    search_fields = ["nom"]
    filtres = ()

    def get_queryset(self):
        filtre = FiltreTerritoireSerializer(data=self.request.query_params)
        filtre.is_valid(raise_exception=True)
        valeurs = filtre.validated_data
        return super().get_queryset().filter(**{c: valeurs[c] for c in self.filtres if c in valeurs})


class RegionViewSet(TerritoireViewSet):
    queryset = Region.objects.all()
    serializer_class = RegionSerializer


class ProvinceViewSet(TerritoireViewSet):
    queryset = Province.objects.all()
    serializer_class = ProvinceSerializer
    filtres = ("region",)


class CommuneViewSet(TerritoireViewSet):
    queryset = Commune.objects.defer("contour")
    serializer_class = CommuneSerializer
    filtres = ("province",)
