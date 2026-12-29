from django.conf import settings
from django.contrib.auth.models import User
from django.db import models
from django.db.models import F, Q
from django.db.models.signals import post_save
from django.dispatch import receiver
from django.utils import timezone

from common.modeles import choix_ck


class Profile(models.Model):
    ROLE_CHOICES = [
        ("admin", "Administrateur"),
        ("user", "Utilisateur"),
    ]

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default="user")
    phone = models.CharField(max_length=30, blank=True)
    organization = models.CharField(max_length=150, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.get_full_name() or self.user.username} ({self.get_role_display()})"


@receiver(post_save, sender=User)
def create_profile(sender, instance, created, **kwargs):
    if created:
        Profile.objects.create(
            user=instance, role="admin" if instance.is_superuser else "user"
        )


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
        "structures.StructureFA", models.PROTECT, related_name="habilitations"
    )
    date_debut = models.DateField("début", default=timezone.localdate)
    date_fin = models.DateField("fin", null=True, blank=True)
    motif = models.CharField(max_length=200, blank=True, default="")
    accorde_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, models.PROTECT, related_name="+", verbose_name="accordée par"
    )
    accorde_le = models.DateTimeField("accordée le", auto_now_add=True)

    class Meta:
        db_table = "missions_habilitation"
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
