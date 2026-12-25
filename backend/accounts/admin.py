from django.contrib import admin
from .models import Profile

admin.site.register(Profile)


from .models import AuditEntry


@admin.register(AuditEntry)
class AuditAdmin(admin.ModelAdmin):
    list_display = ("created_at", "actor_id", "action", "resultat", "method", "route", "target")
    list_filter = ("action", "resultat", "route", "method")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
