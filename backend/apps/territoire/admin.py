from django.contrib import admin
from django.contrib.gis.admin import GISModelAdmin

from . import models


@admin.register(models.Region)
class RegionAdmin(admin.ModelAdmin):
    list_display = ("code", "nom")
    search_fields = ("code", "nom")


@admin.register(models.Province)
class ProvinceAdmin(admin.ModelAdmin):
    list_display = ("code", "nom", "region")
    list_filter = ("region",)
    list_select_related = ("region",)
    search_fields = ("code", "nom")


@admin.register(models.Commune)
class CommuneAdmin(GISModelAdmin):
    list_display = ("nom", "province")
    list_filter = ("province__region",)
    list_select_related = ("province",)
    search_fields = ("nom", "province__nom")
    autocomplete_fields = ("province",)

    def get_queryset(self, request):
        # Le contour, volumineux, ne se charge que sur la fiche.
        return super().get_queryset(request).defer("contour")
