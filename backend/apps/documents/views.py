"""Dépôt, téléchargement et retrait des pièces jointes d'une mission."""

from django.http import FileResponse
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from . import services
from .serializers import DepotSerializer, DocumentSerializer


class DocumentsMixin:
    """Actions ajoutées à `MissionViewSet`, qui fournit les droits et le journal."""

    @action(detail=True, methods=["post"], url_path="documents", parser_classes=[MultiPartParser])
    def documents(self, request, pk=None):
        d = self.valider(DepotSerializer)
        document = services.deposer(pk, d["nature"], d["fichier"], self.droits)
        self.journaliser("depot_document", document=document.pk)
        return Response(DocumentSerializer(document).data, status.HTTP_201_CREATED)

    @action(detail=True, methods=["get", "delete"], url_path=r"documents/(?P<document>\d+)")
    def document(self, request, pk=None, document=None):
        if request.method == "DELETE":
            services.retirer(pk, document, self.droits)
            self.journaliser("retrait_document", document=int(document))
            return Response(status=status.HTTP_204_NO_CONTENT)
        piece = services.trouver(pk, document, self.droits)
        self.journaliser("telechargement", document=piece.pk)
        return FileResponse(
            piece.fichier.open("rb"),
            as_attachment=True,
            filename=piece.nom_original,
            content_type=piece.type_mime,
        )
