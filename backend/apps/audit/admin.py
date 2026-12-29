from django.contrib import admin

from common.administration import LectureSeule

from .models import AuditEntry


@admin.register(AuditEntry)
class AuditAdmin(LectureSeule, admin.ModelAdmin):
    list_display = ("created_at", "actor_id", "action", "resultat", "method", "route", "target")
    list_filter = ("action", "resultat", "route", "method")
