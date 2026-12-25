"""Exécution, compte rendu et historique (MLD § 6)."""

import os
from pathlib import PurePath
from uuid import uuid4

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import models
from django.db.models import F, Q

from config.modeles import AjoutSeul, choix_ck, renseigne

from .mission import Mission, StatutMission

MOTIF_MINIMUM = 5
TAILLE_MAX = 10 * 1024 * 1024


class ActionMission(models.TextChoices):
    SOUMETTRE = "soumettre", "Soumettre"
    VALIDER = "valider", "Valider"
    REFUSER = "refuser", "Refuser"
    DEMARRER = "demarrer", "Démarrer"
    SUSPENDRE = "suspendre", "Suspendre"
    REPRENDRE = "reprendre", "Reprendre"
    CLOTURER = "cloturer", "Clôturer"
    ANNULER = "annuler", "Annuler"
    REGULARISER = "regulariser", "Régulariser"


class Transition(AjoutSeul):
    """Changement de statut d'une mission (RG-18 à RG-20)."""

    mission = models.ForeignKey(Mission, models.CASCADE, related_name="transitions")
    action = models.CharField(max_length=15, choices=ActionMission)
    statut_depart = models.CharField("statut de départ", max_length=25, choices=StatutMission)
    statut_arrivee = models.CharField("statut d'arrivée", max_length=25, choices=StatutMission)
    motif = models.CharField(max_length=500, null=True, blank=True)
    acteur = models.ForeignKey(settings.AUTH_USER_MODEL, models.PROTECT, related_name="+")
    habilitation = models.ForeignKey(
        "missions.Habilitation", models.PROTECT, null=True, blank=True, related_name="transitions"
    )
    horodatage = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["horodatage", "id"]
        indexes = [
            models.Index(fields=["mission", "horodatage"], name="transition_mission_date_idx")
        ]
        constraints = [
            choix_ck("transition_action_ck", "action", ActionMission),
            choix_ck("transition_depart_ck", "statut_depart", StatutMission),
            choix_ck("transition_arrivee_ck", "statut_arrivee", StatutMission),
            models.CheckConstraint(
                condition=~Q(statut_depart=F("statut_arrivee"))
                | Q(action=ActionMission.REGULARISER),
                name="transition_changement_ck",
            ),
            models.CheckConstraint(
                condition=~Q(
                    action__in=[
                        ActionMission.REFUSER,
                        ActionMission.SUSPENDRE,
                        ActionMission.ANNULER,
                    ]
                )
                | renseigne("motif", MOTIF_MINIMUM),
                name="transition_motif_ck",
            ),
        ]


class StatutCompteRendu(models.TextChoices):
    BROUILLON = "brouillon", "Brouillon"
    SOUMIS = "soumis", "Soumis"
    VALIDE = "valide", "Validé"
    REFUSE = "refuse", "Refusé"


class Objectifs(models.TextChoices):
    ATTEINTS = "atteints", "Atteints"
    PARTIELS = "partiels", "Partiellement atteints"
    NON_ATTEINTS = "non_atteints", "Non atteints"


class CompteRendu(models.Model):
    mission = models.OneToOneField(Mission, models.CASCADE, related_name="compte_rendu")
    statut = models.CharField(
        max_length=10, choices=StatutCompteRendu, default=StatutCompteRendu.BROUILLON
    )
    fin_effective = models.DateTimeField(null=True, blank=True)
    resultat = models.TextField("résultat", max_length=2000, blank=True, default="")
    objectifs = models.CharField(max_length=15, choices=Objectifs, null=True, blank=True)
    objectifs_detail = models.TextField(max_length=2000, blank=True, default="")
    observations = models.TextField(max_length=2000, blank=True, default="")
    recommandations = models.TextField(max_length=2000, blank=True, default="")
    redige_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, models.PROTECT, null=True, blank=True, related_name="+"
    )
    modifie_le = models.DateTimeField(auto_now=True)
    soumis_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, models.PROTECT, null=True, blank=True, related_name="+"
    )
    soumis_le = models.DateTimeField(null=True, blank=True)
    revu_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, models.PROTECT, null=True, blank=True, related_name="+"
    )
    revu_le = models.DateTimeField(null=True, blank=True)
    motif_refus = models.CharField(max_length=500, null=True, blank=True)
    version = models.PositiveIntegerField(default=1)

    class Meta:
        verbose_name = "compte rendu"
        verbose_name_plural = "comptes rendus"
        indexes = [models.Index(fields=["statut"], name="compterendu_statut_idx")]
        constraints = [
            choix_ck("compterendu_statut_ck", "statut", StatutCompteRendu),
            choix_ck("compterendu_objectifs_ck", "objectifs", Objectifs, facultatif=True),
            models.CheckConstraint(
                condition=Q(statut=StatutCompteRendu.BROUILLON)
                | Q(
                    fin_effective__isnull=False,
                    objectifs__isnull=False,
                    soumis_par__isnull=False,
                    soumis_le__isnull=False,
                ),
                name="compterendu_soumission_ck",
            ),
            models.CheckConstraint(
                condition=~Q(statut__in=[StatutCompteRendu.VALIDE, StatutCompteRendu.REFUSE])
                | Q(revu_par__isnull=False, revu_le__isnull=False),
                name="compterendu_revue_ck",
            ),
            models.CheckConstraint(
                condition=~Q(statut=StatutCompteRendu.REFUSE)
                | renseigne("motif_refus", MOTIF_MINIMUM),
                name="compterendu_motif_ck",
            ),
        ]


class NiveauIncident(models.TextChoices):
    FAIBLE = "faible", "Faible"
    MODERE = "modere", "Modéré"
    ELEVE = "eleve", "Élevé"
    CRITIQUE = "critique", "Critique"


class Incident(models.Model):
    compte_rendu = models.ForeignKey(CompteRendu, models.CASCADE, related_name="incidents")
    survenu_le = models.DateTimeField()
    niveau = models.CharField(max_length=10, choices=NiveauIncident, default=NiveauIncident.FAIBLE)
    description = models.CharField(max_length=1000)
    ordre = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["ordre", "id"]
        constraints = [choix_ck("incident_niveau_ck", "niveau", NiveauIncident)]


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
    mission = models.ForeignKey(Mission, models.CASCADE, related_name="documents")
    compte_rendu = models.ForeignKey(
        CompteRendu, models.CASCADE, null=True, blank=True, related_name="documents"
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


class TypeEvenement(models.TextChoices):
    CREATION = "creation", "Création"
    MODIFICATION = "modification", "Modification"
    AFFECTATION = "affectation", "Affectation"
    RETRAIT = "retrait", "Retrait"
    STATUT = "statut", "Changement de statut"
    VALIDATION = "validation", "Validation"
    REFUS = "refus", "Refus"
    COMPTE_RENDU = "compte_rendu", "Compte rendu"
    DOCUMENT = "document", "Document"
    URGENCE = "urgence", "Urgence"


class EvenementMission(AjoutSeul):
    """Historique métier affiché dans l'onglet Historique (RG-31)."""

    mission = models.ForeignKey(Mission, models.CASCADE, related_name="evenements")
    horodatage = models.DateTimeField(auto_now_add=True)
    type = models.CharField(max_length=15, choices=TypeEvenement)
    detail = models.CharField("détail", max_length=500)
    donnees = models.JSONField("données", default=dict, blank=True)
    acteur = models.ForeignKey(settings.AUTH_USER_MODEL, models.PROTECT, related_name="+")

    class Meta:
        ordering = ["horodatage", "id"]
        verbose_name = "événement de mission"
        verbose_name_plural = "événements de mission"
        indexes = [
            models.Index(fields=["mission", "horodatage"], name="evenement_mission_date_idx"),
            models.Index(fields=["type"], name="evenement_type_idx"),
        ]
        constraints = [choix_ck("evenement_type_ck", "type", TypeEvenement)]
