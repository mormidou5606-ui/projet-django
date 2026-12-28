"""Administration : référentiels et ressources modifiables, missions en consultation.

Les missions et leur suivi passent par les services métier, seuls garants des règles
de cycle de vie, de chevauchement et d'historique.
"""

from django.contrib import admin
from django.contrib.gis.admin import GISModelAdmin

from . import models


class LectureSeule:
    def has_add_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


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
    list_display = ("libelle", "base_legale", "exige_site", "base_a_confirmer", "actif")
    list_filter = ("actif", "exige_site", "base_a_confirmer")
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


@admin.register(models.SiteProtege)
class SiteProtegeAdmin(GISModelAdmin):
    list_display = ("nom", "nature", "commune", "actif")
    list_filter = ("actif", "nature")
    list_select_related = ("commune",)
    search_fields = ("nom", "commune__nom")
    autocomplete_fields = ("commune",)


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


@admin.register(models.Document)
class DocumentAdmin(LectureSeule, admin.ModelAdmin):
    # Le fichier n'a pas d'URL : son téléchargement journalisé viendra avec l'API.
    list_display = ("nom_original", "mission", "nature", "type_mime", "taille", "depose_le")
    list_filter = ("nature", "type_mime")
    list_select_related = ("mission",)
    exclude = ("fichier",)


@admin.register(models.EvenementMission)
class EvenementMissionAdmin(LectureSeule, admin.ModelAdmin):
    list_display = ("horodatage", "mission", "type", "detail", "acteur")
    list_filter = ("type",)
    list_select_related = ("mission", "acteur")
