"""Référentiels : territoire, grades, fonctions, types, matériel, sites (MLD § 2)."""

from django.contrib.gis.db import models
from django.db.models import Q

from config.modeles import choix_ck, renseigne


class Region(models.Model):
    code = models.CharField(max_length=10, unique=True)
    nom = models.CharField(max_length=120)

    class Meta:
        ordering = ["code"]
        verbose_name = "région"

    def __str__(self):
        return self.nom


class Province(models.Model):
    code = models.CharField(max_length=10, unique=True)
    nom = models.CharField(max_length=120)
    region = models.ForeignKey(Region, models.PROTECT, related_name="provinces")

    class Meta:
        ordering = ["nom"]
        verbose_name = "province ou préfecture"
        verbose_name_plural = "provinces et préfectures"

    def __str__(self):
        return self.nom


class Commune(models.Model):
    nom = models.CharField(max_length=120)
    province = models.ForeignKey(Province, models.PROTECT, related_name="communes")
    contour = models.MultiPolygonField(srid=4326, null=True, blank=True)

    class Meta:
        ordering = ["nom"]
        constraints = [
            models.UniqueConstraint(fields=["province", "nom"], name="commune_province_nom_uk")
        ]

    def __str__(self):
        return self.nom


class Corps(models.TextChoices):
    """Corps de l'art. 27."""

    INSPECTEUR_PRINCIPAL = "inspecteur_principal", "Inspecteurs principaux"
    INSPECTEUR = "inspecteur", "Inspecteurs"
    ASSISTANT_PRINCIPAL = "assistant_principal", "Moussaïds principaux"
    ASSISTANT = "assistant", "Moussaïds"
    HOMME_DE_RANG = "homme_de_rang", "Hommes de rang"


class ModelePersonnel(models.TextChoices):
    """Modèles 3D du personnel (frontend : world/elements/modeles.js).

    Les noms sont ceux des fichiers fournis, pas des grades des Forces Auxiliaires.
    """

    AGENT = "agent", "Agent FA (générique)"
    SERGENT = "sergent", "Fichier « 1 - Sergent »"
    SERGENT_CHEF = "sergent_chef", "Fichier « 2 - Sergent-chef »"
    ADJUDANT = "adjudant", "Fichier « 3 - Adjudant »"
    ADJUDANT_CHEF = "adjudant_chef", "Fichier « 4 - Adjudant-chef »"
    SOUS_LIEUTENANT = "sous_lieutenant", "Fichier « 1 - Sous-lieutenant »"
    LIEUTENANT = "lieutenant", "Fichier « 2 - Lieutenant »"
    CAPITAINE = "capitaine", "Fichier « 3 - Capitaine »"
    COMMANDANT = "commandant", "Fichier « 1 - Commandant »"
    LIEUTENANT_COLONEL = "lieutenant_colonel", "Fichier « 2 - Lieutenant-colonel »"
    COLONEL = "colonel", "Fichier « 3 - Colonel »"
    COLONEL_MAJOR = "colonel_major", "Fichier « 4 - Colonel Major »"


class ModeleVehicule(models.TextChoices):
    FOURGON = "fourgon", "Fourgon FA"


class Grade(models.Model):
    """Grades des Forces Auxiliaires (art. 27), équivalence FAR indicative (art. 28)."""

    code = models.CharField(max_length=30, unique=True)
    libelle = models.CharField("libellé", max_length=80, unique=True)
    corps = models.CharField(max_length=25, choices=Corps)
    rang = models.PositiveSmallIntegerField(unique=True, help_text="1 = le plus élevé")
    equivalence_far = models.CharField("équivalence FAR", max_length=60, null=True, blank=True)
    modele_3d = models.CharField(
        "modèle 3D", max_length=20, choices=ModelePersonnel, null=True, blank=True,
        help_text="Vide : le grade n'est pas plaçable sur la carte.",
    )  # fmt: skip

    class Meta:
        ordering = ["rang"]
        constraints = [
            choix_ck("grade_corps_ck", "corps", Corps),
            choix_ck("grade_modele_ck", "modele_3d", ModelePersonnel, facultatif=True),
            models.CheckConstraint(condition=Q(rang__gt=0), name="grade_rang_ck"),
        ]

    def __str__(self):
        return self.libelle


class Fonction(models.Model):
    code = models.CharField(max_length=30, unique=True)
    libelle = models.CharField("libellé", max_length=60, unique=True)
    est_chef = models.BooleanField("chef de mission", default=False)
    ordre = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["ordre", "libelle"]
        constraints = [
            models.UniqueConstraint(
                fields=["est_chef"], condition=Q(est_chef=True), name="fonction_chef_unique_uk"
            )
        ]

    def __str__(self):
        return self.libelle


class TypeMission(models.Model):
    code = models.CharField(max_length=40, unique=True)
    libelle = models.CharField("libellé", max_length=80, unique=True)
    libelle_court = models.CharField("libellé court", max_length=30)
    base_legale = models.CharField("base légale", max_length=120)
    exige_site = models.BooleanField("exige un site protégé", default=False)
    base_a_confirmer = models.BooleanField("base légale à confirmer", default=False)
    actif = models.BooleanField(default=True)

    class Meta:
        ordering = ["libelle"]
        verbose_name = "type de mission"
        verbose_name_plural = "types de mission"

    def __str__(self):
        return self.libelle


class TypeVehicule(models.Model):
    code = models.CharField(max_length=30, unique=True)
    libelle = models.CharField("libellé", max_length=80, unique=True)
    modele_3d = models.CharField(
        "modèle 3D", max_length=20, choices=ModeleVehicule, null=True, blank=True,
        help_text="Vide : le véhicule n'est pas plaçable sur la carte.",
    )  # fmt: skip

    class Meta:
        ordering = ["libelle"]
        verbose_name = "type de véhicule"
        verbose_name_plural = "types de véhicule"
        constraints = [
            choix_ck("type_vehicule_modele_ck", "modele_3d", ModeleVehicule, facultatif=True)
        ]

    def __str__(self):
        return self.libelle


class ArticleMateriel(models.Model):
    designation = models.CharField("désignation", max_length=120, unique=True)
    categorie = models.CharField("catégorie", max_length=60)
    stock_total = models.PositiveIntegerField(default=0)
    actif = models.BooleanField(default=True)

    class Meta:
        ordering = ["designation"]
        verbose_name = "article de matériel"
        verbose_name_plural = "articles de matériel"
        constraints = [
            models.CheckConstraint(condition=Q(stock_total__gte=0), name="article_stock_ck")
        ]

    def __str__(self):
        return self.designation


class NatureSite(models.TextChoices):
    ADMINISTRATION = "administration", "Administration"
    ETABLISSEMENT_PUBLIC = "etablissement_public", "Établissement public"
    LOCAL_PARTICULIER = "local_particulier", "Local à caractère particulier"


class SiteProtege(models.Model):
    """Site dont les FA peuvent assurer la protection (art. 24, RG-03). Accès restreint."""

    nom = models.CharField(max_length=150)
    nature = models.CharField(max_length=25, choices=NatureSite)
    reference_arrete = models.CharField(
        "référence de l'arrêté", max_length=120, null=True, blank=True
    )
    reference_convention = models.CharField(
        "référence de la convention", max_length=120, null=True, blank=True
    )
    commune = models.ForeignKey(Commune, models.PROTECT, related_name="sites_proteges")
    position = models.PointField(srid=4326, null=True, blank=True)
    actif = models.BooleanField(default=True)

    class Meta:
        ordering = ["nom"]
        verbose_name = "site protégé"
        verbose_name_plural = "sites protégés"
        constraints = [
            models.UniqueConstraint(fields=["nom", "commune"], name="site_nom_commune_uk"),
            choix_ck("site_nature_ck", "nature", NatureSite),
            models.CheckConstraint(
                condition=~Q(nature=NatureSite.ETABLISSEMENT_PUBLIC) | renseigne("reference_convention"),
                name="site_convention_ck",
            ),
        ]

    def __str__(self):
        return self.nom
