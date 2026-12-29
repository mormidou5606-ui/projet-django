"""Pièces jointes privées : contrôle du contenu, dépôt et retrait (A24, MLD § 10)."""

import hashlib
from pathlib import PurePath

from django.db import transaction
from rest_framework.exceptions import NotFound, ValidationError

from apps.missions.models.execution import TypeEvenement
from apps.missions.services.commun import evenement, exiger_ouverte, verrouiller
from apps.missions.services.comptes_rendus import modifiable, verrouiller_compte_rendu
from common.exceptions import Conflit

from .models import TAILLE_MAX, Document, NatureDocument, TypeMime

PIECES_MAX = 10
# Type déduit du contenu : le nom et le type annoncés par le navigateur ne font pas foi.
SIGNATURES = (
    (b"%PDF-", TypeMime.PDF, {".pdf"}),
    (b"\xff\xd8\xff", TypeMime.JPEG, {".jpg", ".jpeg"}),
    (b"\x89PNG\r\n\x1a\n", TypeMime.PNG, {".png"}),
)


def _analyser(fichier):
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


def _autoriser(mission, nature, droits):
    """Vérifie le droit d'écriture. Renvoie le compte rendu concerné, s'il y en a un."""
    if nature != NatureDocument.PIECE_COMPTE_RENDU:
        droits.exiger("modifier", mission)
        exiger_ouverte(mission)
        return None
    droits.exiger("rediger", mission)
    cr = verrouiller_compte_rendu(mission)
    if not modifiable(mission, cr):
        raise Conflit("Compte rendu verrouillé : déjà soumis, validé ou mission fermée.")
    return cr


def deposer(pk, nature, fichier, droits):
    type_mime, empreinte = _analyser(fichier)
    document = None
    try:
        with transaction.atomic():
            mission = verrouiller(pk, droits)
            cr = _autoriser(mission, nature, droits)
            nombre = mission.documents.filter(nature=nature).count()
            if nature == NatureDocument.ORDRE_MISSION and nombre:
                raise Conflit("Un ordre de mission est déjà joint. Retirez-le d'abord.")
            if nombre >= PIECES_MAX:
                raise Conflit(f"{PIECES_MAX} pièces au maximum.")
            document = Document(
                mission=mission,
                compte_rendu=cr,
                nature=nature,
                fichier=fichier,
                nom_original=PurePath(fichier.name).name[-255:],
                type_mime=type_mime,
                taille=fichier.size,
                empreinte_sha256=empreinte,
                depose_par=droits.user,
            )
            document.save()
            evenement(
                mission,
                droits.user,
                TypeEvenement.DOCUMENT,
                f"{document.get_nature_display()} : {document.nom_original} ajouté.",
            )
    except Exception:
        # La base est annulée, pas le disque : ne laisser aucun fichier orphelin.
        if document is not None and document.fichier._committed:
            document.fichier.storage.delete(document.fichier.name)
        raise
    return document


def trouver(pk, document_id, droits):
    """Document lisible par l'utilisateur."""
    missions = droits.missions().select_related("commune__province").defer("commune__contour")
    mission = missions.filter(pk=pk).first()
    if mission is None:
        raise NotFound("Mission introuvable.")
    droits.exiger("interne", mission)
    document = mission.documents.filter(pk=document_id).first()
    if document is None:
        raise NotFound("Document introuvable.")
    return document


@transaction.atomic
def retirer(pk, document_id, droits):
    mission = verrouiller(pk, droits)
    document = mission.documents.filter(pk=document_id).first()
    if document is None:
        raise NotFound("Document introuvable.")
    _autoriser(mission, document.nature, droits)
    fichier = document.fichier
    document.delete()
    evenement(
        mission,
        droits.user,
        TypeEvenement.DOCUMENT,
        f"{document.get_nature_display()} : {document.nom_original} retiré.",
    )
    transaction.on_commit(lambda: fichier.storage.delete(fichier.name))
