"""Administration : référentiels et ressources modifiables, missions en consultation.

Les missions et leur suivi passent par les services métier, seuls garants des règles
de cycle de vie, de chevauchement et d'historique.
"""

from django.contrib import admin
from django.contrib.gis.admin import GISModelAdmin

from common.administration import LectureSeule

from . import models


@admin.register(models.Agent)
class AgentAdmin(admin.ModelAdmin):
    list_display = ("matricule", "nom", "prenom", "grade", "structure", "position", "actif")
    list_filter = ("actif", "position", "grade__corps")
    list_select_related = ("grade", "structure")
    search_fields = ("matricule", "nom", "prenom")
    autocomplete_fields = ("structure", "user")
    readonly_fields = ("cree_le", "modifie_le")


@admin.register(models.Vehicule)
class VehiculeAdmin(admin.ModelAdmin):
    list_display = ("immatriculation", "type", "structure", "etat", "actif")
    list_filter = ("actif", "etat", "type")
    list_select_related = ("type", "structure")
    search_fields = ("immatriculation", "marque")
    autocomplete_fields = ("structure", "conducteur")


@admin.register(models.Habilitation)
class HabilitationAdmin(admin.ModelAdmin):
    list_display = ("user", "role", "structure", "date_debut", "date_fin", "accorde_par")
    list_filter = ("role",)
    list_select_related = ("user", "structure", "accorde_par")
    search_fields = ("user__username", "structure__name")
    autocomplete_fields = ("user", "structure")
    readonly_fields = ("accorde_par", "accorde_le")

    def save_model(self, request, obj, form, change):
        if not change:
            obj.accorde_par = request.user
        super().save_model(request, obj, form, change)


class ConsultationInline(LectureSeule, admin.StackedInline):
    model = models.ConsultationMinistre


class SuiviInline(LectureSeule, admin.TabularInline):
    extra = 0


class AgentInline(SuiviInline):
    model = models.AffectationAgent
    fields = ("agent", "fonction", "affecte_par", "affecte_le")
    readonly_fields = fields


class VehiculeInline(SuiviInline):
    model = models.AffectationVehicule


class MaterielInline(SuiviInline):
    model = models.AllocationMateriel


class BesoinVehiculeInline(SuiviInline):
    model = models.BesoinVehicule


class BesoinMaterielInline(SuiviInline):
    model = models.BesoinMateriel


class TransitionInline(SuiviInline):
    model = models.Transition


@admin.register(models.Mission)
class MissionAdmin(LectureSeule, GISModelAdmin):
    list_display = ("reference", "intitule", "type", "structure", "debut_prevu", "statut")
    list_filter = ("statut", "priorite", "confidentialite", "type")
    list_select_related = ("type", "structure")
    search_fields = ("reference", "intitule")
    date_hierarchy = "debut_prevu"
    inlines = (
        ConsultationInline,
        AgentInline,
        VehiculeInline,
        MaterielInline,
        BesoinVehiculeInline,
        BesoinMaterielInline,
        TransitionInline,
    )


class IncidentInline(SuiviInline):
    model = models.Incident


@admin.register(models.CompteRendu)
class CompteRenduAdmin(LectureSeule, admin.ModelAdmin):
    list_display = ("mission", "statut", "objectifs", "soumis_le", "revu_le")
    list_filter = ("statut", "objectifs")
    list_select_related = ("mission",)
    search_fields = ("mission__reference",)
    inlines = (IncidentInline,)


@admin.register(models.EvenementMission)
class EvenementMissionAdmin(LectureSeule, admin.ModelAdmin):
    list_display = ("horodatage", "mission", "type", "detail", "acteur")
    list_filter = ("type",)
    list_select_related = ("mission", "acteur")
