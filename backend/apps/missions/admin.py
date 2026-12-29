"""Administration : référentiels et ressources modifiables, missions en consultation.

Les missions et leur suivi passent par les services métier, seuls garants des règles
de cycle de vie, de chevauchement et d'historique.
"""

from django.contrib import admin
from django.contrib.gis.admin import GISModelAdmin

from common.administration import LectureSeule

from . import models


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
