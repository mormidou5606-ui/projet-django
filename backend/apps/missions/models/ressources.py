"""Personnel, parc et habilitations (MLD § 3)."""

from django.conf import settings
from django.db import models
from django.db.models import F, Q
from django.utils import timezone

from common.modeles import choix_ck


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
    structure = models.ForeignKey("teams.RescueTeam", models.PROTECT, related_name="agents")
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
        ordering = ["nom", "prenom"]
        indexes = [models.Index(fields=["nom", "prenom"], name="agent_nom_prenom_idx")]
        constraints = [choix_ck("agent_position_ck", "position", PositionStatutaire)]

    def __str__(self):
        return f"{self.nom} {self.prenom} ({self.matricule})"


class EtatVehicule(models.TextChoices):
    DISPONIBLE = "disponible", "Disponible"
    MAINTENANCE = "maintenance", "En maintenance"
    HORS_SERVICE = "hors_service", "Hors service"


class Vehicule(models.Model):
    immatriculation = models.CharField(max_length=20, unique=True)
    type = models.ForeignKey("referentiels.TypeVehicule", models.PROTECT, related_name="vehicules")
    marque = models.CharField("marque et modèle", max_length=60, blank=True, default="")
    structure = models.ForeignKey("teams.RescueTeam", models.PROTECT, related_name="vehicules")
    etat = models.CharField(
        "état", max_length=15, choices=EtatVehicule, default=EtatVehicule.DISPONIBLE
    )
    conducteur = models.ForeignKey(
        Agent, models.SET_NULL, null=True, blank=True, related_name="vehicules_attitres"
    )
    actif = models.BooleanField(default=True)

    class Meta:
        ordering = ["immatriculation"]
        verbose_name = "véhicule"
        constraints = [choix_ck("vehicule_etat_ck", "etat", EtatVehicule)]

    def __str__(self):
        return self.immatriculation


class RoleApplicatif(models.TextChoices):
    """Rôles de la phase 1, § 5."""

    INSPECTION = "inspection", "Inspection générale"
    CMD_REGIONAL = "cmd_regional", "Commandement régional"
    CMD_PROVINCIAL = "cmd_provincial", "Commandement provincial"
    CHEF_UNITE = "chef_unite", "Chef d'unité"
    OPERATEUR = "operateur", "Opérateur"
    LECTEUR = "lecteur", "Lecteur"
    ADMIN = "admin", "Administration technique"


class Habilitation(models.Model):
    """Rôle d'un utilisateur sur une structure et ses descendants (RG-30)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        models.PROTECT,
        related_name="habilitations",
        verbose_name="utilisateur",
    )
    role = models.CharField("rôle", max_length=20, choices=RoleApplicatif)
    structure = models.ForeignKey(
        "teams.RescueTeam", models.PROTECT, related_name="habilitations"
    )
    date_debut = models.DateField("début", default=timezone.localdate)
    date_fin = models.DateField("fin", null=True, blank=True)
    motif = models.CharField(max_length=200, blank=True, default="")
    accorde_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, models.PROTECT, related_name="+", verbose_name="accordée par"
    )
    accorde_le = models.DateTimeField("accordée le", auto_now_add=True)

    class Meta:
        ordering = ["user", "-date_debut"]
        indexes = [
            models.Index(fields=["user", "date_fin"], name="habilitation_user_fin_idx"),
            models.Index(
                fields=["user"],
                condition=Q(date_fin__isnull=True),
                name="habilitation_ouverte_idx",
            ),
        ]
        constraints = [
            choix_ck("habilitation_role_ck", "role", RoleApplicatif),
            models.CheckConstraint(
                condition=Q(date_fin__isnull=True) | Q(date_fin__gte=F("date_debut")),
                name="habilitation_dates_ck",
            ),
            models.UniqueConstraint(
                fields=["user", "role", "structure"],
                condition=Q(date_fin__isnull=True),
                name="habilitation_ouverte_uk",
            ),
        ]

    def __str__(self):
        return f"{self.user} : {self.get_role_display()} ({self.structure})"
