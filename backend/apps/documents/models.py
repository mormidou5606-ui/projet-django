"""Pièces jointes privées des missions (MLD § 6)."""

import os
from pathlib import PurePath
from uuid import uuid4

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import models
from django.db.models import Q

from common.modeles import choix_ck

TAILLE_MAX = 10 * 1024 * 1024


class NatureDocument(models.TextChoices):
    ORDRE_MISSION = "ordre_mission", "Ordre de mission"
    PIECE_MISSION = "piece_mission", "Pièce de la mission"
    PIECE_COMPTE_RENDU = "piece_compte_rendu", "Pièce du compte rendu"


class TypeMime(models.TextChoices):
    PDF = "application/pdf", "PDF"
    JPEG = "image/jpeg", "JPEG"
    PNG = "image/png", "PNG"


class StockageDocuments(FileSystemStorage):
    """Stockage privé : hors de tout dossier servi par le web, sans URL publique."""

    @property
    def base_location(self):
        return settings.DOCUMENTS_ROOT

    @property
    def location(self):
        return os.path.abspath(self.base_location)

    def url(self, name):
        raise ValueError("Document privé : passer par l'API.")


def stockage_documents():
    return StockageDocuments()


def chemin_document(instance, nom):
    return f"missions/{uuid4().hex}{PurePath(nom).suffix.lower()[:10]}"


class Document(models.Model):
    mission = models.ForeignKey("missions.Mission", models.CASCADE, related_name="documents")
    compte_rendu = models.ForeignKey(
        "missions.CompteRendu", models.CASCADE, null=True, blank=True, related_name="documents"
    )
    nature = models.CharField(max_length=20, choices=NatureDocument)
    fichier = models.FileField(max_length=255, storage=stockage_documents, upload_to=chemin_document)
    nom_original = models.CharField(max_length=255)
    type_mime = models.CharField(max_length=40, choices=TypeMime)
    taille = models.PositiveIntegerField(help_text="Octets")
    empreinte_sha256 = models.CharField(max_length=64)
    depose_par = models.ForeignKey(settings.AUTH_USER_MODEL, models.PROTECT, related_name="+")
    depose_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "missions_document"
        ordering = ["depose_le", "id"]
        constraints = [
            choix_ck("document_nature_ck", "nature", NatureDocument),
            choix_ck("document_mime_ck", "type_mime", TypeMime),
            models.CheckConstraint(
                condition=Q(taille__gte=1, taille__lte=TAILLE_MAX), name="document_taille_ck"
            ),
            models.CheckConstraint(
                condition=Q(nature=NatureDocument.PIECE_COMPTE_RENDU, compte_rendu__isnull=False)
                | (
                    ~Q(nature=NatureDocument.PIECE_COMPTE_RENDU) & Q(compte_rendu__isnull=True)
                ),
                name="document_compterendu_ck",
            ),
            models.UniqueConstraint(
                fields=["mission"],
                condition=Q(nature=NatureDocument.ORDRE_MISSION),
                name="document_ordre_unique_uk",
            ),
        ]
