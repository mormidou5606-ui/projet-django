"""Lecture et écriture de tableaux CSV et Excel, sans règle métier."""

import csv
import io
import zipfile
from datetime import date, datetime

from django.http import HttpResponse
from openpyxl import Workbook, load_workbook
from openpyxl.cell import WriteOnlyCell
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE

COLONNES_MAX = 50
DECOMPRESSE_MAX = 50 * 1024 * 1024
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
# Un tableur exécute un texte qui commence par l'un de ces caractères.
FORMULE = ("=", "+", "-", "@", "\t", "\r")


class FichierIllisible(ValueError):
    """Le message est destiné à l'utilisateur."""


def _texte(valeur):
    if valeur is None:
        return ""
    if isinstance(valeur, datetime):
        valeur = valeur.date()
    if isinstance(valeur, date):
        return valeur.isoformat()
    texte = str(valeur).strip()
    # Retire l'apostrophe ajoutée par `reponse_csv`.
    return texte[1:] if texte[:1] == "'" and texte[1:].startswith(FORMULE) else texte


def _lignes(rangees, maximum):
    """Renvoie (en-têtes, [(numéro de ligne, cellules)]), sans les lignes vides."""
    rangees = iter(rangees)
    entetes = [_texte(c) for c in next(rangees, ())]
    if not any(entetes):
        raise FichierIllisible("La première ligne doit contenir les noms des colonnes.")
    lignes = []
    for numero, rangee in enumerate(rangees, start=2):
        cellules = [_texte(c) for c in rangee]
        if not any(cellules):
            continue
        if len(lignes) == maximum:
            raise FichierIllisible(f"{maximum} lignes au maximum par fichier.")
        lignes.append((numero, cellules))
    return entetes, lignes


def lire_csv(contenu, maximum):
    """UTF-8, ou Windows-1252 (Excel français). Séparateur : point-virgule, virgule, tabulation."""
    if b"\x00" in contenu:
        raise FichierIllisible("Ce fichier n'est pas un CSV.")
    try:
        texte = contenu.decode("utf-8-sig")
    except UnicodeDecodeError:
        texte = contenu.decode("cp1252", errors="replace")
    separateur = max(";,\t", key=texte.partition("\n")[0].count)
    try:
        return _lignes(csv.reader(io.StringIO(texte, newline=""), delimiter=separateur), maximum)
    except csv.Error as erreur:
        raise FichierIllisible("CSV mal formé.") from erreur


def lire_xlsx(contenu, maximum):
    """Première feuille. Les formules sont lues par leur dernier résultat connu."""
    try:
        with zipfile.ZipFile(io.BytesIO(contenu)) as archive:
            if sum(f.file_size for f in archive.infolist()) > DECOMPRESSE_MAX:
                raise FichierIllisible("Fichier Excel trop volumineux une fois décompressé.")
        classeur = load_workbook(io.BytesIO(contenu), read_only=True, data_only=True)
        try:
            feuille = classeur.worksheets[0]
            return _lignes(feuille.iter_rows(values_only=True, max_col=COLONNES_MAX), maximum)
        finally:
            classeur.close()
    except FichierIllisible:
        raise
    except Exception as erreur:  # openpyxl lève des erreurs très variées sur un fichier abîmé.
        raise FichierIllisible("Fichier Excel illisible.") from erreur


def reponse_fichier(contenu, type_mime, nom):
    reponse = HttpResponse(contenu, content_type=type_mime)
    reponse["Content-Disposition"] = f'attachment; filename="{nom}"'
    reponse["X-Content-Type-Options"] = "nosniff"
    return reponse


def reponse_csv(nom, entetes, lignes):
    tampon = io.StringIO(newline="")
    ecrivain = csv.writer(tampon, delimiter=";")
    ecrivain.writerow(entetes)
    for ligne in lignes:
        ecrivain.writerow(
            [f"'{v}" if isinstance(v, str) and v.startswith(FORMULE) else v for v in ligne]
        )
    contenu = tampon.getvalue().encode("utf-8-sig")
    return reponse_fichier(contenu, "text/csv; charset=utf-8", f"{nom}.csv")


def reponse_xlsx(nom, entetes, lignes):
    classeur = Workbook(write_only=True)
    feuille = classeur.create_sheet("Export")

    def cellule(valeur):
        if not isinstance(valeur, str):
            return valeur
        c = WriteOnlyCell(feuille, ILLEGAL_CHARACTERS_RE.sub("", valeur))
        c.data_type = "s"  # Jamais une formule.
        return c

    feuille.append(list(entetes))
    for ligne in lignes:
        feuille.append([cellule(v) for v in ligne])
    tampon = io.BytesIO()
    classeur.save(tampon)
    return reponse_fichier(tampon.getvalue(), XLSX, f"{nom}.xlsx")
