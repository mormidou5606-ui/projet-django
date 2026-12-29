from django.contrib import admin

from .models import RescueTeam


@admin.register(RescueTeam)
class RescueTeamAdmin(admin.ModelAdmin):
    list_display = ("name", "type", "niveau", "parent", "province", "actif")
    list_filter = ("actif", "niveau", "type")
    list_select_related = ("parent", "province")
    search_fields = ("name", "code")
    autocomplete_fields = ("parent", "province", "responsable")
    filter_horizontal = ("members",)
    readonly_fields = ("position",)
