from django.contrib import admin

from common.administration import LectureSeule

from . import models


@admin.register(models.Document)
class DocumentAdmin(LectureSeule, admin.ModelAdmin):
    # Le fichier n'a pas d'URL : son téléchargement journalisé viendra avec l'API.
    list_display = ("nom_original", "mission", "nature", "type_mime", "taille", "depose_le")
    list_filter = ("nature", "type_mime")
    list_select_related = ("mission",)
    exclude = ("fichier",)
