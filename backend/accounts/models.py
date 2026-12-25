from django.db import models
from django.contrib.auth.models import User
from django.db.models.signals import post_save
from django.dispatch import receiver

from config.modeles import AjoutSeul, choix_ck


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


class ResultatAudit(models.TextChoices):
    SUCCES = "succes", "Succès"
    REFUS = "refus", "Refus"
    ERREUR = "erreur", "Erreur"


class AuditEntry(AjoutSeul):
    """Journal d'audit non modifiable (RG-31)."""

    actor_id = models.PositiveBigIntegerField()
    method = models.CharField(max_length=8)
    route = models.CharField(max_length=120)
    target = models.PositiveBigIntegerField(null=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    action = models.CharField(max_length=40, default="requete")
    objet_type = models.CharField(max_length=40, null=True, blank=True)
    resultat = models.CharField(
        max_length=10, choices=ResultatAudit, default=ResultatAudit.SUCCES
    )
    adresse_ip = models.GenericIPAddressField(null=True, blank=True)
    details = models.JSONField(default=dict, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=["actor_id", "created_at"], name="audit_acteur_date_idx"),
            models.Index(fields=["objet_type", "target"], name="audit_objet_idx"),
        ]
        constraints = [choix_ck("audit_resultat_ck", "resultat", ResultatAudit)]
