from django.contrib import admin

from . import models


@admin.register(models.Grade)
class GradeAdmin(admin.ModelAdmin):
    list_display = ("rang", "libelle", "corps", "equivalence_far", "modele_3d")
    list_display_links = ("libelle",)
    list_editable = ("modele_3d",)
    list_filter = ("corps",)
    search_fields = ("code", "libelle")


@admin.register(models.Fonction)
class FonctionAdmin(admin.ModelAdmin):
    list_display = ("libelle", "code", "est_chef", "ordre")


@admin.register(models.TypeMission)
class TypeMissionAdmin(admin.ModelAdmin):
    list_display = ("libelle", "base_legale", "base_a_confirmer", "actif")
    list_filter = ("actif", "base_a_confirmer")
    search_fields = ("code", "libelle")


@admin.register(models.TypeVehicule)
class TypeVehiculeAdmin(admin.ModelAdmin):
    list_display = ("libelle", "code", "modele_3d")
    list_editable = ("modele_3d",)


@admin.register(models.ArticleMateriel)
class ArticleMaterielAdmin(admin.ModelAdmin):
    list_display = ("designation", "categorie", "stock_total", "actif")
    list_editable = ("stock_total",)
    list_filter = ("actif", "categorie")
    search_fields = ("designation",)
