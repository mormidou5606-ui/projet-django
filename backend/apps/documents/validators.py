"""Contrôle des fichiers déposés : taille, type réel et empreinte."""

import hashlib
from pathlib import PurePath

from rest_framework.exceptions import ValidationError

from .models import TAILLE_MAX, TypeMime

# Type déduit du contenu : le nom et le type annoncés par le navigateur ne font pas foi.
SIGNATURES = (
    (b"%PDF-", TypeMime.PDF, {".pdf"}),
    (b"\xff\xd8\xff", TypeMime.JPEG, {".jpg", ".jpeg"}),
    (b"\x89PNG\r\n\x1a\n", TypeMime.PNG, {".png"}),
)


def analyser(fichier):
    """Renvoie (type MIME, empreinte SHA-256) ou refuse le fichier."""
    if not 1 <= fichier.size <= TAILLE_MAX:
        raise ValidationError({"fichier": "Taille maximale : 10 Mo. Un fichier vide est refusé."})
    debut = fichier.read(8)
    extension = PurePath(fichier.name).suffix.lower()
    for signature, type_mime, extensions in SIGNATURES:
        if debut.startswith(signature) and extension in extensions:
            break
    else:
        raise ValidationError({"fichier": "Formats acceptés : PDF, JPG et PNG."})
    fichier.seek(0)
    empreinte = hashlib.sha256()
    for bloc in fichier.chunks():
        empreinte.update(bloc)
    fichier.seek(0)
    return type_mime, empreinte.hexdigest()
