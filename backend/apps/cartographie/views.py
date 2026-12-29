from django.contrib.gis.geos import Polygon
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminOrReadOnly, est_admin
from apps.territoire.models import Commune, Province, Region
from common.exports import exporter

from . import echanges, services
from .models import PointInteret
from .serializers import (
    CommuneSerializer,
    FiltrePoiSerializer,
    FiltreTerritoireSerializer,
    ImportSerializer,
    PointInteretSerializer,
    ProvinceSerializer,
    RegionSerializer,
)


class PointInteretViewSet(viewsets.ModelViewSet):
    """Lecture pour tout compte connecté, écriture pour les administrateurs."""

    # Le contour des communes est volumineux et inutile ici.
    queryset = PointInteret.objects.select_related("region", "province", "commune").defer(
        "commune__contour"
    )
    serializer_class = PointInteretSerializer
    permission_classes = [IsAdminOrReadOnly]
    throttle_scope = None
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ["nom__unaccent", "description__unaccent"]
    ordering_fields = ["nom", "categorie", "statut", "modifie_le"]

    def get_queryset(self):
        qs = super().get_queryset().espace_courant()
        admin = est_admin(self.request.user)
        if self.action not in ("list", "geojson", "exporter"):
            return qs if admin else qs.filter(actif=True)
        filtre = FiltrePoiSerializer(data=self.request.query_params)
        filtre.is_valid(raise_exception=True)
        f = filtre.validated_data
        qs = qs.filter(actif=not (admin and f["archives"]))
        for champ in ("region", "province", "commune", "statut"):
            if champ in f:
                qs = qs.filter(**{champ: f[champ]})
        if f.get("categorie"):
            qs = qs.filter(categorie__in=f["categorie"])
        if "bbox" in f:
            emprise = Polygon.from_bbox(f["bbox"])
            emprise.srid = 4326
            qs = qs.filter(position__intersects=emprise)
        return qs

    def perform_destroy(self, instance):
        services.definir_actif(instance, False, self.request.user)

    @action(detail=True, methods=["post"])
    def restaurer(self, request, pk=None):
        poi = services.definir_actif(self.get_object(), True, request.user)
        return Response(self.get_serializer(poi).data)

    @action(detail=False)
    def geojson(self, request):
        return Response(services.vers_geojson(self.filter_queryset(self.get_queryset())))


    @action(detail=False, url_path="export", throttle_scope="export")
    def exporter(self, request):
        """Fichier CSV, Excel ou GeoJSON, avec les filtres de la liste."""
        points = self.filter_queryset(self.get_queryset())
        return exporter(
            request,
            "poi",
            points,
            echanges.COLONNES,
            echanges.lignes_export,
            geojson=services.vers_geojson,
        )

    @action(
        detail=False,
        methods=["post"],
        url_path="import",
        parser_classes=[MultiPartParser],
        throttle_scope="import",
    )
    def importer(self, request):
        """Aperçu par défaut, import avec `confirmer`."""
        demande = ImportSerializer(data=request.data)
        demande.is_valid(raise_exception=True)
        rapport = echanges.importer(user=request.user, **demande.validated_data)
        request._request.audit = {
            "action": "import" if rapport["importe"] else "import_apercu",
            "objet_type": "poi",
            # Le rapport complet est rendu à l'utilisateur ; le journal garde les totaux.
            "details": {
                k: v for k, v in rapport.items() if k not in ("lignes", "colonnes_ignorees")
            },
        }
        refuse = demande.validated_data["confirmer"] and not rapport["importe"]
        return Response(rapport, 400 if refuse else 201 if rapport["importe"] else 200)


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
