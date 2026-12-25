from django.contrib import admin
from django.contrib.gis.admin import GISModelAdmin

from . import services
from .models import PointInteret


@admin.register(PointInteret)
class PointInteretAdmin(GISModelAdmin):
    list_display = ("nom", "categorie", "region", "province", "statut", "actif", "est_demo")
    list_filter = ("est_demo", "actif", "statut", "categorie", "region")
    list_select_related = ("region", "province")
    search_fields = ("nom", "identifiant", "source")
    autocomplete_fields = ("region", "province", "commune")
    readonly_fields = ("est_demo", "verifie_par", "cree_par", "cree_le", "modifie_par", "modifie_le")

    def get_readonly_fields(self, request, obj=None):
        return (*self.readonly_fields, "identifiant") if obj else self.readonly_fields

    def save_model(self, request, obj, form, change):
        services.enregistrer(obj, request.user)

    def has_delete_permission(self, request, obj=None):
        # Un POI s'archive en décochant « actif ».
        return False
