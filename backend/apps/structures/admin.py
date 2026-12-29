from django.contrib import admin

from .models import Agent, StructureFA, Vehicule


@admin.register(StructureFA)
class StructureAdmin(admin.ModelAdmin):
    list_display = ("name", "type", "niveau", "parent", "province", "actif")
    list_filter = ("actif", "niveau", "type")
    list_select_related = ("parent", "province")
    search_fields = ("name", "code")
    autocomplete_fields = ("parent", "province", "responsable")
    filter_horizontal = ("members",)
    readonly_fields = ("position",)


@admin.register(Agent)
class AgentAdmin(admin.ModelAdmin):
    list_display = ("matricule", "nom", "prenom", "grade", "structure", "position", "actif")
    list_filter = ("actif", "position", "grade__corps")
    list_select_related = ("grade", "structure")
    search_fields = ("matricule", "nom", "prenom")
    autocomplete_fields = ("structure", "user")
    readonly_fields = ("cree_le", "modifie_le")


@admin.register(Vehicule)
class VehiculeAdmin(admin.ModelAdmin):
    list_display = ("immatriculation", "type", "structure", "etat", "actif")
    list_filter = ("actif", "etat", "type")
    list_select_related = ("type", "structure")
    search_fields = ("immatriculation", "marque")
    autocomplete_fields = ("structure", "conducteur")
