"""Points d'intérêt de la carte."""

import uuid

from django.conf import settings
from django.contrib.gis.db import models
from django.core.exceptions import ValidationError
from django.core.validators import URLValidator
from django.db.models import Q
from django.utils import timezone

from apps.referentiels.models import ModelePersonnel, ModeleVehicule
from apps.territoire.models import Commune, Region
from common.geo import locate
from common.modeles import choix_ck, renseigne

from .groupes import identifiant


class CategoriePoi(models.TextChoices):
    """Catégories de la couche FA du frontend (faPoi.js)."""

    INSPECTION = "inspection", "Inspections générales"
    COMMANDEMENT = "commandement", "Commandements régionaux"
    ADMINISTRATION = "administration", "Administrations provinciales et préfectorales"
    UNITE = "unite", "Unités, casernes et postes"
    FORMATION = "formation", "Centres de formation"
    SERVICE = "service", "Services administratifs et sociaux"
    SANTE = "sante", "Établissements de santé"
    SOCIAL = "social", "Infrastructures sociales"


class StatutPoi(models.TextChoices):
    A_VERIFIER = "a_verifier", "À vérifier"
    VERIFIE = "verifie", "Vérifié"


# Environ 1 km : les contours des communes sont simplifiés.
TOLERANCE_DEGRES = 0.01


def nouvel_identifiant():
    return f"poi-{uuid.uuid4().hex}"


class PointInteretQuerySet(models.QuerySet):
    def espace_courant(self):
        """Une base de démonstration ne montre que du fictif, les autres jamais."""
        return self.filter(est_demo=settings.DATA_ORIGIN == "demo")


class PointInteret(models.Model):
    """Lieu administratif, social ou public, avec sa source. Position facultative."""

    identifiant = models.CharField(
        max_length=120,
        unique=True,
        default=nouvel_identifiant,
        help_text="Référence stable, reprise de la source si elle existe.",
    )
    nom = models.CharField(max_length=200)
    categorie = models.CharField("catégorie", max_length=20, choices=CategoriePoi)
    region = models.ForeignKey(
        "territoire.Region",
        models.PROTECT,
        null=True,
        blank=True,
        related_name="points_interet",
        verbose_name="région",
    )
    province = models.ForeignKey(
        "territoire.Province", models.PROTECT, null=True, blank=True, related_name="points_interet"
    )
    commune = models.ForeignKey(
        "territoire.Commune", models.PROTECT, null=True, blank=True, related_name="points_interet"
    )
    position = models.PointField(srid=4326, null=True, blank=True)
    description = models.TextField(max_length=2000, blank=True, default="")
    source = models.CharField(max_length=300)
    source_url = models.URLField(
        "lien de la source",
        max_length=500,
        blank=True,
        default="",
        validators=[URLValidator(schemes=["http", "https"])],
    )
    statut = models.CharField(max_length=10, choices=StatutPoi, default=StatutPoi.A_VERIFIER)
    date_verification = models.DateField("date de vérification", null=True, blank=True)
    verifie_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
        verbose_name="vérifié par",
    )
    est_demo = models.BooleanField("donnée de démonstration", default=False, editable=False)
    actif = models.BooleanField(default=True, help_text="Décoché : archivé, absent de la carte.")
    cree_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
        verbose_name="créé par",
        help_text="Vide pour un import en ligne de commande.",
    )
    cree_le = models.DateTimeField("créé le", auto_now_add=True)
    modifie_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
        verbose_name="modifié par",
    )
    modifie_le = models.DateTimeField("modifié le", auto_now=True)

    objects = PointInteretQuerySet.as_manager()

    class Meta:
        db_table = "maps_pointinteret"
        ordering = ["nom", "id"]
        verbose_name = "point d'intérêt"
        verbose_name_plural = "points d'intérêt"
        indexes = [
            models.Index(fields=["est_demo", "actif", "categorie"], name="poi_espace_categorie_idx")
        ]
        constraints = [
            choix_ck("poi_categorie_ck", "categorie", CategoriePoi),
            choix_ck("poi_statut_ck", "statut", StatutPoi),
            models.CheckConstraint(condition=renseigne("nom"), name="poi_nom_ck"),
            models.CheckConstraint(condition=renseigne("source"), name="poi_source_ck"),
            models.CheckConstraint(
                condition=~Q(statut=StatutPoi.VERIFIE) | Q(date_verification__isnull=False),
                name="poi_verification_ck",
            ),
        ]

    def __str__(self):
        return self.nom

    @property
    def latitude(self):
        return self.position.y if self.position else None

    @property
    def longitude(self):
        return self.position.x if self.position else None

    def ecart_territorial(self):
        """Niveau déclaré le plus précis dont la position est éloignée, ou None.

        Sans contour en base pour ce niveau, le contrôle est impossible : None.
        """
        if not self.position:
            return None
        for champ, chemin in (
            ("commune", "pk"),
            ("province", "province"),
            ("region", "province__region"),
        ):
            valeur = getattr(self, f"{champ}_id")
            if valeur is None:
                continue
            zone = Commune.objects.filter(contour__isnull=False, **{chemin: valeur})
            if not zone.exists():
                continue
            proche = zone.filter(contour__dwithin=(self.position, TOLERANCE_DEGRES))
            return None if proche.exists() else champ
        return None

    def _completer_depuis_position(self):
        """Déduit la commune de la position, si elle respecte la saisie."""
        zone = Commune.objects.filter(contour__covers=self.position)
        if self.province_id:
            zone = zone.filter(province=self.province_id)
        elif self.region_id:
            zone = zone.filter(province__region=self.region_id)
        self.commune = zone.select_related("province__region").first()

    def clean(self):
        """Complète le rattachement et la vérification, puis contrôle leur cohérence."""
        super().clean()
        code_region = "?"
        if self.position:
            code_region = locate(self.latitude, self.longitude)
            if code_region == "?":
                raise ValidationError(
                    {"position": "Point hors des 12 régions du référentiel marocain."}
                )
            if self.commune_id is None:
                self._completer_depuis_position()
        if self.commune:
            if self.province_id is None:
                self.province = self.commune.province
            elif self.province_id != self.commune.province_id:
                raise ValidationError({"commune": "Commune hors de la province indiquée."})
        if self.province:
            if self.region_id is None:
                self.region = self.province.region
            elif self.region_id != self.province.region_id:
                raise ValidationError({"province": "Province hors de la région indiquée."})
        if self.region_id is None and self.position:
            self.region = Region.objects.filter(code=code_region).first()
        if champ := self.ecart_territorial():
            raise ValidationError({champ: "La position se trouve hors de ce territoire."})

        if self.statut != StatutPoi.VERIFIE:
            self.date_verification = None
        elif self.date_verification is None:
            self.date_verification = timezone.localdate()
        elif self.date_verification > timezone.localdate():
            raise ValidationError({"date_verification": "La date ne peut pas être future."})


# Modèles génériques de la palette : ni grade ni type de véhicule.
GENERIQUES = {"agent": ("personnel", "Agent FA"), "fourgon": ("vehicule", "Fourgon FA")}
ModeleElement = models.TextChoices(
    "ModeleElement",
    {m.name: (m.value, m.label) for m in (*ModelePersonnel, *ModeleVehicule)},
)


class GroupeMission(models.Model):
    """Groupe de mission (GM). Son numéro est sa clé : unique et jamais réattribué."""

    mission = models.ForeignKey(
        "missions.Mission", on_delete=models.CASCADE, related_name="groupes"
    )

    class Meta:
        ordering = ["id"]
        verbose_name = "groupe de mission (GM)"
        verbose_name_plural = "groupes de mission (GM)"

    def __str__(self):
        return identifiant(self.pk)


class ElementCarte(models.Model):
    """Élément 3D posé à la main sur la carte d'une mission. Il ne suit aucune position réelle."""

    mission = models.ForeignKey(
        "missions.Mission", on_delete=models.CASCADE, related_name="elements"
    )
    groupe = models.ForeignKey(
        GroupeMission,
        models.SET_NULL,
        null=True,
        blank=True,
        related_name="elements",
        verbose_name="groupe de mission (GM)",
    )
    modele = models.CharField("modèle", max_length=20, choices=ModeleElement)
    grade = models.ForeignKey("referentiels.Grade", models.PROTECT, null=True, blank=True, related_name="+")
    type_vehicule = models.ForeignKey(
        "referentiels.TypeVehicule", models.PROTECT, null=True, blank=True, related_name="+"
    )
    position = models.PointField(srid=4326)
    orientation = models.PositiveSmallIntegerField(default=0, help_text="Degrés, sens horaire ; 0 : de face pour l'observateur.")

    class Meta:
        db_table = "maps_elementcarte"
        ordering = ["id"]
        verbose_name = "élément de la carte"
        verbose_name_plural = "éléments de la carte"
        constraints = [
            choix_ck("element_modele_ck", "modele", ModeleElement),
            models.CheckConstraint(
                condition=Q(grade__isnull=True) | Q(type_vehicule__isnull=True),
                name="element_grade_ou_vehicule_ck",
            ),
            models.CheckConstraint(condition=Q(orientation__lt=360), name="element_orientation_ck"),
        ]

    def __str__(self):
        return f"{self.nom} n° {self.pk}"

    @property
    def nom(self):
        if self.grade_id or self.type_vehicule_id:
            return (self.grade or self.type_vehicule).libelle
        return GENERIQUES[self.modele][1] if self.modele in GENERIQUES else self.get_modele_display()

    @property
    def latitude(self):
        return self.position.y

    @property
    def longitude(self):
        return self.position.x
