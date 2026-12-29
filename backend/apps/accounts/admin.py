from django.contrib import admin

from .models import Habilitation, Profile

admin.site.register(Profile)


@admin.register(Habilitation)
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
