"""Découpage territorial : régions, provinces ou préfectures, communes (MLD § 2)."""

from django.contrib.gis.db import models


class Region(models.Model):
    code = models.CharField(max_length=10, unique=True)
    nom = models.CharField(max_length=120)

    class Meta:
        db_table = "missions_region"
        ordering = ["code"]
        verbose_name = "région"

    def __str__(self):
        return self.nom


class Province(models.Model):
    code = models.CharField(max_length=10, unique=True)
    nom = models.CharField(max_length=120)
    region = models.ForeignKey(Region, models.PROTECT, related_name="provinces")

    class Meta:
        db_table = "missions_province"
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
        db_table = "missions_commune"
        ordering = ["nom"]
        constraints = [
            models.UniqueConstraint(fields=["province", "nom"], name="commune_province_nom_uk")
        ]

    def __str__(self):
        return self.nom
