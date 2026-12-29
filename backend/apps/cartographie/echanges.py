"""Import et export des points d'intérêt : CSV, Excel et GeoJSON."""

import hashlib
import json
import math
from pathlib import PurePath

from django.core.exceptions import ValidationError
from django.db import connection, transaction
from django.utils.dateparse import parse_date
from rest_framework import serializers

from apps.territoire.models import Commune, Province, Region
from common.exceptions import Conflit
from common.modeles import cle_nom, cle_province
from common.tableur import FichierIllisible, lire_csv, lire_xlsx

from .models import CategoriePoi, PointInteret, StatutPoi
from .services import modifier

TAILLE_MAX = 5 * 1024 * 1024
LIGNES_MAX = 1000
COLONNES = (
    "identifiant",
    "nom",
    "categorie",
    "region",
    "province",
    "commune",
    "latitude",
    "longitude",
    "description",
    "source",
    "source_url",
    "statut",
    "date_verification",
)
OBLIGATOIRES = ("nom", "categorie", "source")
# Environ 50 m : même nom et même catégorie à cette distance, c'est le même lieu.
DOUBLON_DEGRES = 0.0005
VERROU_IMPORT = 7081


# --- Lecture ---------------------------------------------------------------
def _refuser_constante(nom):
    raise ValueError(nom)


def _lire_geojson(contenu, maximum):
    """Même résultat que les tableaux : (en-têtes, [(numéro, cellules)])."""
    try:
        donnees = json.loads(contenu.decode("utf-8-sig"), parse_constant=_refuser_constante)
    except (ValueError, RecursionError) as erreur:
        raise FichierIllisible("JSON mal formé.") from erreur
    if not isinstance(donnees, dict) or donnees.get("type") != "FeatureCollection":
        raise FichierIllisible("Le fichier n'est pas une FeatureCollection GeoJSON.")
    entites = donnees.get("features")
    if not isinstance(entites, list):
        raise FichierIllisible("La FeatureCollection n'a pas de liste « features ».")
    crs = donnees.get("crs")
    if crs and not any(c in json.dumps(crs) for c in ("CRS84", "4326")):
        raise FichierIllisible("Seules les coordonnées WGS84 (EPSG:4326) sont acceptées.")
    if len(entites) > maximum:
        raise FichierIllisible(f"{maximum} lignes au maximum par fichier.")
    entetes, lignes = list(COLONNES), []
    for numero, f in enumerate(entites, start=1):
        f = f if isinstance(f, dict) else {}
        p = f.get("properties")
        valeurs = dict(p) if isinstance(p, dict) else {}
        entetes += [c for c in valeurs if c not in entetes]
        if f.get("id") is not None:
            valeurs["identifiant"] = f["id"]
        g = f.get("geometry")
        valeurs.pop("latitude", None), valeurs.pop("longitude", None)
        if g is not None:
            ponctuelle = isinstance(g, dict) and g.get("type") == "Point"
            point = g.get("coordinates") if ponctuelle else None
            if isinstance(point, list) and len(point) >= 2:
                valeurs["longitude"], valeurs["latitude"] = point[:2]
            else:
                valeurs["latitude"] = valeurs["longitude"] = "géométrie non ponctuelle"
        lignes.append((numero, valeurs))
    return entetes, [
        (n, ["" if v.get(c) is None else str(v[c]).strip() for c in entetes]) for n, v in lignes
    ]


LECTEURS = {
    ".csv": ("csv", lire_csv),
    ".xlsx": ("xlsx", lire_xlsx),
    ".geojson": ("geojson", _lire_geojson),
    ".json": ("geojson", _lire_geojson),
}


def _erreur_fichier(message):
    return serializers.ValidationError({"fichier": [message]})


def lire(fichier):
    """Contrôle le fichier. Renvoie (format, empreinte, colonnes ignorées, lignes)."""
    if not 1 <= fichier.size <= TAILLE_MAX:
        raise _erreur_fichier("Taille maximale : 5 Mo. Un fichier vide est refusé.")
    lecteur = LECTEURS.get(PurePath(fichier.name).suffix.lower())
    if lecteur is None:
        raise _erreur_fichier("Formats acceptés : CSV, XLSX et GeoJSON.")
    contenu = fichier.read()
    try:
        entetes, lignes = lecteur[1](contenu, LIGNES_MAX)
    except FichierIllisible as erreur:
        raise _erreur_fichier(str(erreur)) from erreur
    if not lignes:
        raise _erreur_fichier("Le fichier ne contient aucune ligne de données.")

    connues = {cle_nom(c): c for c in COLONNES}
    colonnes = [connues.get(cle_nom(e)) for e in entetes]
    reconnues = [c for c in colonnes if c]
    if doubles := sorted({c for c in reconnues if reconnues.count(c) > 1}):
        raise _erreur_fichier(f"Colonne présente deux fois : {', '.join(doubles)}.")
    if manquantes := [c for c in OBLIGATOIRES if c not in reconnues]:
        raise _erreur_fichier(f"Colonne obligatoire absente : {', '.join(manquantes)}.")
    return (
        lecteur[0],
        hashlib.sha256(contenu).hexdigest(),
        [e for e, c in zip(entetes, colonnes) if e and not c],
        [(n, {c: v for c, v in zip(colonnes, cellules) if c}) for n, cellules in lignes],
    )


# --- Contrôle d'une ligne --------------------------------------------------
class Territoire:
    """Recherche par nom, dans la limite du niveau supérieur s'il est fourni."""

    def __init__(self):
        self.index = {"region": {}, "province": {}, "commune": {}}
        for r in Region.objects.all():
            self._ajouter("region", cle_nom(r.nom), r)
        for p in Province.objects.all():
            self._ajouter("province", cle_province(p.nom), p)
        for c in Commune.objects.defer("contour").select_related("province"):
            self._ajouter("commune", cle_nom(c.nom), c)

    def _ajouter(self, niveau, cle, objet):
        self.index[niveau].setdefault(cle, []).append(objet)

    def trouver(self, ligne, erreurs):
        region = self._un("region", ligne, erreurs, lambda o: True)
        province = self._un(
            "province", ligne, erreurs, lambda o: not region or o.region_id == region.pk
        )
        commune = self._un(
            "commune",
            ligne,
            erreurs,
            lambda o: (not province or o.province_id == province.pk)
            and (not region or o.province.region_id == region.pk),
        )
        return {"region": region, "province": province, "commune": commune}

    def _un(self, niveau, ligne, erreurs, garder):
        nom = ligne.get(niveau)
        if not nom:
            return None
        cle = cle_province(nom) if niveau == "province" else cle_nom(nom)
        trouves = [o for o in self.index[niveau].get(cle, []) if garder(o)]
        if len(trouves) == 1:
            return trouves[0]
        erreurs[niveau] = [
            f"« {nom} » désigne plusieurs territoires : préciser le niveau supérieur."
            if trouves
            else f"« {nom} » absent du référentiel ou hors du territoire indiqué."
        ]
        return None


def _choix(choix, valeur):
    """Accepte le code ou le libellé."""
    cle = cle_nom(valeur)
    return next((c for c, nom in choix.choices if cle in (cle_nom(c), cle_nom(nom))), None)


def _nombre(valeur):
    nombre = float(valeur.replace(",", "."))
    if not math.isfinite(nombre):
        raise ValueError(valeur)
    return nombre


def _convertir(ligne, territoire):
    """Renvoie (champs du POI, erreurs par colonne)."""
    erreurs = {}
    champs = {
        c: ligne[c]
        for c in ("identifiant", "nom", "description", "source", "source_url")
        if ligne.get(c)
    }
    for c in OBLIGATOIRES:
        if not ligne.get(c):
            erreurs[c] = ["Valeur obligatoire."]
    for c, valeur in ligne.items():
        if "\x00" in valeur:
            erreurs[c] = ["Caractère interdit."]
    for c, choix in (("categorie", CategoriePoi), ("statut", StatutPoi)):
        if ligne.get(c):
            champs[c] = _choix(choix, ligne[c])
            if champs[c] is None:
                erreurs[c] = [f"« {ligne[c]} » inconnu. Valeurs : {', '.join(choix.values)}."]
    latitude, longitude = ligne.get("latitude"), ligne.get("longitude")
    if bool(latitude) != bool(longitude):
        erreurs["latitude"] = ["Renseigner les deux coordonnées ou les laisser vides."]
    elif latitude:
        for c, limite in (("latitude", 90), ("longitude", 180)):
            try:
                champs[c] = _nombre(ligne[c])
                if abs(champs[c]) > limite:
                    raise ValueError(c)
            except ValueError:
                erreurs[c] = ["Coordonnée WGS84 invalide."]
    if ligne.get("date_verification"):
        try:
            champs["date_verification"] = parse_date(ligne["date_verification"])
        except ValueError:
            champs["date_verification"] = None
        if champs["date_verification"] is None:
            erreurs["date_verification"] = ["Format attendu : AAAA-MM-JJ."]
    champs.update(territoire.trouver(ligne, erreurs))
    return champs, erreurs


class Doublons:
    """POI déjà présents, en base ou plus haut dans le fichier."""

    def __init__(self):
        self.identifiants, self.lieux = {}, {}
        for p in PointInteret.objects.only(
            "identifiant", "nom", "categorie", "position", "province", "est_demo"
        ):
            self.ajouter(p, "déjà en base")

    def ajouter(self, poi, origine):
        self.identifiants[poi.identifiant] = origine
        self.lieux.setdefault((cle_nom(poi.nom), poi.categorie), []).append((poi, origine))

    def par_identifiant(self, identifiant):
        origine = self.identifiants.get(identifiant)
        return origine and f"Identifiant « {identifiant} » {origine}."

    def par_lieu(self, poi):
        for autre, origine in self.lieux.get((cle_nom(poi.nom), poi.categorie), []):
            if poi.position and autre.position:
                meme = poi.position.distance(autre.position) <= DOUBLON_DEGRES
            else:
                meme = not poi.position and not autre.position and (
                    poi.province_id == autre.province_id
                )
            if meme:
                return f"Même nom, catégorie et lieu que « {autre.identifiant} » ({origine})."
        return None


# --- Import ----------------------------------------------------------------
def _traiter(lignes, user):
    """Enregistre les lignes correctes et renvoie le compte rendu de chacune."""
    territoire, doublons, rapport = Territoire(), Doublons(), []
    for numero, ligne in lignes:
        resultat = {"ligne": numero, "nom": ligne.get("nom", ""), "statut": "invalide"}
        rapport.append(resultat)
        champs, erreurs = _convertir(ligne, territoire)
        if message := doublons.par_identifiant(champs.get("identifiant")):
            resultat |= {"statut": "doublon", "message": message}
            continue
        if not erreurs:
            try:
                with transaction.atomic():
                    poi = modifier(PointInteret(), champs, user, contraintes=False)
                    if message := doublons.par_lieu(poi):
                        transaction.set_rollback(True)
            except ValidationError as erreur:
                erreurs = erreur.message_dict
            else:
                if message:
                    resultat |= {"statut": "doublon", "message": message}
                    continue
        if erreurs:
            resultat["erreurs"] = erreurs
            continue
        doublons.ajouter(poi, f"ligne {numero} du fichier")
        resultat["statut"] = "valide"
    return rapport


def importer(fichier, user, empreinte="", confirmer=False, ignorer_invalides=False):
    """Aperçu, ou import si `confirmer`. Les deux exécutent les mêmes contrôles.

    L'aperçu annule sa transaction. L'import exige l'empreinte de l'aperçu, donc le même
    fichier. Tout est enregistré, ou rien. Un doublon n'est jamais importé.
    """
    format_, calculee, ignorees, lignes = lire(fichier)
    if confirmer and empreinte != calculee:
        raise Conflit("Le fichier diffère de l'aperçu. Relancer l'aperçu avant d'importer.")
    with transaction.atomic():
        with connection.cursor() as curseur:
            # Deux imports simultanés ne peuvent pas créer les mêmes doublons.
            curseur.execute("SELECT pg_advisory_xact_lock(%s)", [VERROU_IMPORT])
        details = _traiter(lignes, user)
        nombre = {
            s: sum(d["statut"] == s for d in details) for s in ("valide", "invalide", "doublon")
        }
        importe = confirmer and (ignorer_invalides or not nombre["invalide"])
        if not importe:
            transaction.set_rollback(True)
    return {
        "importe": importe,
        "format": format_,
        "empreinte": calculee,
        "total": len(details),
        "valides": nombre["valide"],
        "invalides": nombre["invalide"],
        "doublons": nombre["doublon"],
        "crees": nombre["valide"] if importe else 0,
        "colonnes_ignorees": ignorees,
        "lignes": details,
    }


# --- Export ----------------------------------------------------------------
def lignes_export(points):
    """Mêmes colonnes que l'import : un fichier exporté peut être réimporté."""
    for p in points:
        yield [
            p.identifiant,
            p.nom,
            p.categorie,
            p.region.nom if p.region else "",
            p.province.nom if p.province else "",
            p.commune.nom if p.commune else "",
            p.latitude,
            p.longitude,
            p.description,
            p.source,
            p.source_url,
            p.statut,
            p.date_verification,
        ]
