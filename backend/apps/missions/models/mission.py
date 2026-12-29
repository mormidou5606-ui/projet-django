"""Mission, préparation et affectations (MLD § 4 et 5)."""

from datetime import timedelta

from django.conf import settings
from django.contrib.gis.db import models
from django.contrib.postgres.indexes import GinIndex
from django.db.models import F, Q

from common.modeles import choix_ck, renseigne


class Priorite(models.TextChoices):
    BASSE = "basse", "Basse"
    NORMALE = "normale", "Normale"
    HAUTE = "haute", "Haute"
    URGENTE = "urgente", "Urgente"


class Fondement(models.TextChoices):
    """Fondement d'emploi (RG-07)."""

    CMD_PROVINCIAL = "cmd_provincial", "Commandement provincial (art. 15)"
    DISPOSITION_GOUVERNEUR = "disposition_gouverneur", "Disposition du gouverneur (art. 16)"
    GARDE_TERRITORIALE = "garde_territoriale", "Garde territoriale (art. 17)"
    INTERVENTION_GENERALE = "intervention_generale", "Intervention générale (art. 21 al. 1)"
    URGENCE_GOUVERNEUR = "urgence_gouverneur", "Urgence, gouverneur (art. 21 al. 2)"


class Delegataire(models.TextChoices):
    MINISTRE = "ministre", "Ministre de l'Intérieur"
    INSPECTEUR_GENERAL = "inspecteur_general", "Inspecteur général"


class StatutMission(models.TextChoices):
    PLANIFIEE = "planifiee", "Planifiée"
    EN_ATTENTE = "en_attente_validation", "En attente de validation"
    VALIDEE = "validee", "Validée"
    EN_COURS = "en_cours", "En cours"
    SUSPENDUE = "suspendue", "Suspendue"
    TERMINEE = "terminee", "Terminée"
    ANNULEE = "annulee", "Annulée"


class Confidentialite(models.TextChoices):
    NORMAL = "normal", "Normal"
    RESTREINT = "restreint", "Restreint"


DUREE_MAX = timedelta(days=366)


class Mission(models.Model):
    """Mise en œuvre temporaire et déterminée d'une unité (RG-01).

    `statut` ne change que par une Transition (C11), `numero` est attribué par le service.
    """

    reference = models.CharField("référence", max_length=20, unique=True, editable=False)
    annee = models.PositiveSmallIntegerField("année")
    numero = models.PositiveIntegerField("numéro")
    intitule = models.CharField("intitulé", max_length=150)
    type = models.ForeignKey("referentiels.TypeMission", models.PROTECT, related_name="missions")
    objectif = models.CharField(max_length=600)
    priorite = models.CharField(
        "priorité", max_length=10, choices=Priorite, default=Priorite.NORMALE
    )
    autorite_demandeuse = models.CharField("autorité demandeuse", max_length=150)
    reference_ordre = models.CharField("référence de l'ordre", max_length=40)
    fondement_emploi = models.CharField(
        "fondement d'emploi", max_length=25, choices=Fondement, default=Fondement.CMD_PROVINCIAL
    )
    reference_autorisation = models.CharField(
        "référence de l'autorisation", max_length=120, null=True, blank=True
    )
    delegataire = models.CharField(
        "délégataire", max_length=20, choices=Delegataire, null=True, blank=True
    )
    commune = models.ForeignKey("territoire.Commune", models.PROTECT, related_name="missions")
    lieu = models.CharField(max_length=150)
    position = models.PointField(srid=4326, null=True, blank=True)
    zone = models.PolygonField("zone d'intervention", srid=4326, null=True, blank=True)
    debut_prevu = models.DateTimeField("début prévu")
    fin_prevue = models.DateTimeField("fin prévue")
    debut_effectif = models.DateTimeField("début effectif", null=True, blank=True)
    structure = models.ForeignKey(
        "structures.StructureFA", models.PROTECT, related_name="missions", verbose_name="unité concernée"
    )
    chef_pressenti = models.CharField(max_length=100, blank=True, default="")
    # Vide : effectif non précisé, donc sans plafond d'affectation.
    effectif_prevu = models.PositiveSmallIntegerField("effectif prévu", null=True, blank=True)
    equipement_autre = models.CharField("autre équipement", max_length=300, blank=True, default="")
    notes = models.TextField(max_length=1000, blank=True, default="")
    statut = models.CharField(
        max_length=25, choices=StatutMission, default=StatutMission.PLANIFIEE
    )
    confidentialite = models.CharField(
        "confidentialité", max_length=10, choices=Confidentialite, default=Confidentialite.NORMAL
    )
    cree_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, models.PROTECT, related_name="+", verbose_name="créée par"
    )
    cree_le = models.DateTimeField("créée le", auto_now_add=True)
    modifie_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
        verbose_name="modifiée par",
    )
    modifie_le = models.DateTimeField("modifiée le", auto_now=True)
    version = models.PositiveIntegerField(default=1)
    archivee_le = models.DateTimeField("archivée le", null=True, blank=True)

    class Meta:
        ordering = ["-debut_prevu", "-id"]
        indexes = [
            models.Index(fields=["statut"], name="mission_statut_idx"),
            models.Index(fields=["debut_prevu", "fin_prevue"], name="mission_periode_idx"),
            models.Index(fields=["structure", "statut"], name="mission_structure_statut_idx"),
            models.Index(
                fields=["archivee_le"],
                condition=Q(archivee_le__isnull=True),
                name="mission_non_archivee_idx",
            ),
            GinIndex(
                fields=["reference", "intitule"],
                opclasses=["gin_trgm_ops", "gin_trgm_ops"],
                name="mission_recherche_idx",
            ),
        ]
        constraints = [
            models.UniqueConstraint(fields=["annee", "numero"], name="mission_annee_numero_uk"),
            models.CheckConstraint(condition=Q(numero__gt=0), name="mission_numero_ck"),
            models.CheckConstraint(
                condition=Q(fin_prevue__gt=F("debut_prevu"))
                & Q(fin_prevue__lte=F("debut_prevu") + DUREE_MAX),
                name="mission_dates_ck",
            ),
            models.CheckConstraint(
                condition=Q(effectif_prevu__gte=1, effectif_prevu__lte=2000),
                name="mission_effectif_ck",
            ),
            models.CheckConstraint(
                condition=Q(reference__regex=r"^FA-[0-9]{4}-[0-9]{3,}$"),
                name="mission_reference_ck",
            ),
            choix_ck("mission_priorite_ck", "priorite", Priorite),
            choix_ck("mission_statut_ck", "statut", StatutMission),
            choix_ck("mission_fondement_ck", "fondement_emploi", Fondement),
            choix_ck("mission_delegataire_ck", "delegataire", Delegataire, facultatif=True),
            choix_ck("mission_confidentialite_ck", "confidentialite", Confidentialite),
            models.CheckConstraint(
                condition=~Q(fondement_emploi=Fondement.INTERVENTION_GENERALE)
                | (renseigne("reference_autorisation") & Q(delegataire__isnull=False)),
                name="mission_autorisation_ck",
            ),
            models.CheckConstraint(
                condition=Q(debut_effectif__isnull=True)
                | ~Q(
                    statut__in=[
                        StatutMission.PLANIFIEE,
                        StatutMission.EN_ATTENTE,
                        StatutMission.VALIDEE,
                    ]
                )
                | Q(fondement_emploi=Fondement.URGENCE_GOUVERNEUR),
                name="mission_debut_effectif_ck",
            ),
        ]

    def __str__(self):
        return f"{self.reference} · {self.intitule}"

    @property
    def latitude(self):
        return self.position.y if self.position else None

    @property
    def longitude(self):
        return self.position.x if self.position else None

    def save(self, *args, **kwargs):
        if self._state.adding and not self.reference:
            self.reference = f"FA-{self.annee}-{self.numero:03d}"
        super().save(*args, **kwargs)


class ConsultationMinistre(models.Model):
    """Consultation immédiate du ministre en cas d'urgence (art. 21 al. 2, RG-09)."""

    class Moyen(models.TextChoices):
        TELEPHONE = "telephone", "Téléphone"
        MESSAGE = "message", "Message"
        ECRIT = "ecrit", "Écrit"
        AUTRE = "autre", "Autre"

    mission = models.OneToOneField(Mission, models.CASCADE, related_name="consultation_ministre")
    consulte_le = models.DateTimeField("consulté le")
    moyen = models.CharField(max_length=10, choices=Moyen)
    interlocuteur = models.CharField(max_length=150)
    observations = models.CharField(max_length=1000, blank=True, default="")
    saisi_par = models.ForeignKey(settings.AUTH_USER_MODEL, models.PROTECT, related_name="+")
    saisi_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "consultation du ministre"
        verbose_name_plural = "consultations du ministre"
        constraints = [
            models.CheckConstraint(
                condition=Q(moyen__in=["telephone", "message", "ecrit", "autre"]),
                name="consultation_moyen_ck",
            )
        ]


class BesoinVehicule(models.Model):
    mission = models.ForeignKey(Mission, models.CASCADE, related_name="besoins_vehicules")
    type = models.ForeignKey("referentiels.TypeVehicule", models.PROTECT, related_name="+")
    quantite = models.PositiveSmallIntegerField("quantité")

    class Meta:
        verbose_name = "besoin en véhicules"
        verbose_name_plural = "besoins en véhicules"
        constraints = [
            models.UniqueConstraint(fields=["mission", "type"], name="besoin_vehicule_uk"),
            models.CheckConstraint(
                condition=Q(quantite__gte=1, quantite__lte=50), name="besoin_vehicule_quantite_ck"
            ),
        ]


class BesoinMateriel(models.Model):
    mission = models.ForeignKey(Mission, models.CASCADE, related_name="besoins_materiels")
    article = models.ForeignKey("referentiels.ArticleMateriel", models.PROTECT, related_name="+")

    class Meta:
        verbose_name = "besoin en matériel"
        verbose_name_plural = "besoins en matériel"
        constraints = [
            models.UniqueConstraint(fields=["mission", "article"], name="besoin_materiel_uk")
        ]


class Affectation(models.Model):
    """Auteur et date communs aux trois affectations."""

    affecte_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, models.PROTECT, related_name="+", verbose_name="affecté par"
    )
    affecte_le = models.DateTimeField("affecté le", auto_now_add=True)

    class Meta:
        abstract = True


class AffectationAgent(Affectation):
    mission = models.ForeignKey(Mission, models.CASCADE, related_name="affectations_agents")
    agent = models.ForeignKey("structures.Agent", models.PROTECT, related_name="affectations")
    fonction = models.ForeignKey("referentiels.Fonction", models.PROTECT, related_name="affectations")
    est_chef = models.BooleanField(default=False, editable=False)

    class Meta:
        verbose_name = "affectation d'agent"
        verbose_name_plural = "affectations d'agents"
        constraints = [
            models.UniqueConstraint(fields=["mission", "agent"], name="affectation_agent_uk"),
            models.UniqueConstraint(
                fields=["mission"], condition=Q(est_chef=True), name="affectation_chef_unique_uk"
            ),
        ]

    def save(self, *args, **kwargs):
        # Copie contrôlée, nécessaire à l'index unique partiel (MLD § 9).
        self.est_chef = self.fonction.est_chef
        if (champs := kwargs.get("update_fields")) is not None:
            kwargs["update_fields"] = {*champs, "est_chef"}
        super().save(*args, **kwargs)


class AffectationVehicule(Affectation):
    mission = models.ForeignKey(Mission, models.CASCADE, related_name="affectations_vehicules")
    vehicule = models.ForeignKey("structures.Vehicule", models.PROTECT, related_name="affectations")

    class Meta:
        verbose_name = "affectation de véhicule"
        verbose_name_plural = "affectations de véhicules"
        constraints = [
            models.UniqueConstraint(fields=["mission", "vehicule"], name="affectation_vehicule_uk")
        ]


class EtatMateriel(models.TextChoices):
    BON = "bon", "Bon"
    A_VERIFIER = "a_verifier", "À vérifier"
    HORS_SERVICE = "hors_service", "Hors service"


class AllocationMateriel(Affectation):
    mission = models.ForeignKey(Mission, models.CASCADE, related_name="allocations_materiel")
    article = models.ForeignKey(
        "referentiels.ArticleMateriel", models.PROTECT, related_name="allocations"
    )
    quantite_prevue = models.PositiveIntegerField("quantité prévue", default=0)
    quantite_affectee = models.PositiveIntegerField("quantité affectée", default=0)
    etat = models.CharField("état", max_length=15, choices=EtatMateriel, default=EtatMateriel.BON)

    class Meta:
        verbose_name = "allocation de matériel"
        verbose_name_plural = "allocations de matériel"
        constraints = [
            models.UniqueConstraint(fields=["mission", "article"], name="allocation_materiel_uk"),
            models.CheckConstraint(
                condition=Q(quantite_prevue__gte=0, quantite_affectee__gte=0),
                name="allocation_quantites_ck",
            ),
            choix_ck("allocation_etat_ck", "etat", EtatMateriel),
        ]
