"""Personnel et parc des structures (MLD § 3)."""

from django.conf import settings
from django.db import models

from common.modeles import choix_ck

from .structure import StructureFA


class PositionStatutaire(models.TextChoices):
    """Positions de l'art. 29."""

    ACTIVITE = "activite", "En activité"
    DETACHEMENT = "detachement", "Détachement"
    DISPOSITION = "disposition", "Mise à disposition"
    NON_ACTIVITE = "non_activite", "Non-activité"


class Agent(models.Model):
    """Membre des FA affectable à une mission. Données personnelles."""

    matricule = models.CharField(max_length=20, unique=True)
    nom = models.CharField(max_length=80)
    prenom = models.CharField("prénom", max_length=80)
    grade = models.ForeignKey("referentiels.Grade", models.PROTECT, related_name="agents")
    structure = models.ForeignKey(StructureFA, models.PROTECT, related_name="agents")
    position = models.CharField(
        max_length=15, choices=PositionStatutaire, default=PositionStatutaire.ACTIVITE
    )
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        models.SET_NULL,
        null=True,
        blank=True,
        related_name="agent",
        verbose_name="compte utilisateur",
    )
    actif = models.BooleanField(default=True)
    cree_le = models.DateTimeField("créé le", auto_now_add=True)
    modifie_le = models.DateTimeField("modifié le", auto_now=True)

    class Meta:
        db_table = "missions_agent"
        ordering = ["nom", "prenom"]
        indexes = [models.Index(fields=["nom", "prenom"], name="agent_nom_prenom_idx")]
        constraints = [choix_ck("agent_position_ck", "position", PositionStatutaire)]

    def __str__(self):
        return f"{self.nom} {self.prenom} ({self.matricule})"

    @property
    def nom_complet(self):
        """Grade, prénom et nom, comme sur les ordres et comptes rendus."""
        return f"{self.grade.libelle} {self.prenom} {self.nom}"


class EtatVehicule(models.TextChoices):
    DISPONIBLE = "disponible", "Disponible"
    MAINTENANCE = "maintenance", "En maintenance"
    HORS_SERVICE = "hors_service", "Hors service"


class Vehicule(models.Model):
    immatriculation = models.CharField(max_length=20, unique=True)
    type = models.ForeignKey("referentiels.TypeVehicule", models.PROTECT, related_name="vehicules")
    marque = models.CharField("marque et modèle", max_length=60, blank=True, default="")
    structure = models.ForeignKey(StructureFA, models.PROTECT, related_name="vehicules")
    etat = models.CharField(
        "état", max_length=15, choices=EtatVehicule, default=EtatVehicule.DISPONIBLE
    )
    conducteur = models.ForeignKey(
        Agent, models.SET_NULL, null=True, blank=True, related_name="vehicules_attitres"
    )
    actif = models.BooleanField(default=True)

    class Meta:
        db_table = "missions_vehicule"
        ordering = ["immatriculation"]
        verbose_name = "véhicule"
        constraints = [choix_ck("vehicule_etat_ck", "etat", EtatVehicule)]

    def __str__(self):
        return self.immatriculation
