"""Services métier des points d'intérêt : toute écriture passe par `enregistrer`."""

from django.conf import settings
from django.contrib.gis.geos import Point
from django.core.exceptions import ValidationError
from django.db import transaction

from apps.territoire.models import Commune, Province, Region
from common.modeles import cle_nom

from .models import PointInteret, StatutPoi


def en_demonstration():
    return settings.DATA_ORIGIN == "demo"


@transaction.atomic
def enregistrer(poi, user=None, contraintes=True):
    """Contrôle puis enregistre un POI, avec l'auteur et le vérificateur.

    `contraintes=False` évite de rejouer en requêtes les CHECK que PostgreSQL applique déjà.
    """
    if poi._state.adding:
        poi.est_demo = en_demonstration()
        poi.cree_par = user
        deja_verifie = False
    else:
        ancien = PointInteret.objects.select_for_update().get(pk=poi.pk)
        deja_verifie = ancien.statut == StatutPoi.VERIFIE
        poi.modifie_par = user
    if poi.statut != StatutPoi.VERIFIE:
        poi.verifie_par = None
    elif not deja_verifie:
        poi.verifie_par = user
    poi.full_clean(validate_constraints=contraintes)
    poi.save()
    return poi


def modifier(poi, champs, user=None, contraintes=True):
    """Applique les champs reçus. `latitude` et `longitude` deviennent `position`."""
    champs = dict(champs)
    if "latitude" in champs or "longitude" in champs:
        latitude = champs.pop("latitude", poi.latitude)
        longitude = champs.pop("longitude", poi.longitude)
        poi.position = None if latitude is None else Point(longitude, latitude, srid=4326)
    for nom, valeur in champs.items():
        setattr(poi, nom, valeur)
    return enregistrer(poi, user, contraintes)


def definir_actif(poi, actif, user):
    """Archive ou restaure un POI. Aucune ligne n'est supprimée."""
    poi.actif = actif
    return enregistrer(poi, user)


def vers_geojson(points):
    """FeatureCollection au format lu par la couche FA du frontend."""
    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": p.identifiant,
                "properties": {
                    "pk": p.pk,
                    "nom": p.nom,
                    "categorie": p.categorie,
                    "region": p.region.nom if p.region else "",
                    "province": p.province.nom if p.province else "",
                    "commune": p.commune.nom if p.commune else "",
                    "description": p.description,
                    "source": p.source,
                    "source_url": p.source_url,
                    "statut": p.statut,
                    "date_verification": p.date_verification,
                },
                "geometry": {"type": "Point", "coordinates": [p.longitude, p.latitude]}
                if p.position
                else None,
            }
            for p in points
        ],
    }


def _index(queryset, parent=None):
    return {
        (getattr(o, parent) if parent else None, cle_nom(o.nom)): o for o in queryset
    }


@transaction.atomic
def importer_geojson(donnees, user=None):
    """Ajoute les POI absents, sans toucher aux existants.

    Renvoie (créés, déjà présents, avertissements). Une entrée invalide annule tout.
    """
    regions = _index(Region.objects.all())
    provinces = _index(Province.objects.all(), "region_id")
    communes = _index(Commune.objects.defer("contour"), "province_id")
    presents = set(PointInteret.objects.values_list("identifiant", flat=True))
    crees, ignores, avertissements = 0, 0, []
    for entree in donnees["features"]:
        identifiant, p = entree["id"], entree["properties"]
        if identifiant in presents:
            ignores += 1
            continue

        def trouver(index, parent, champ):
            nom = p.get(champ)
            trouve = index.get((parent, cle_nom(nom))) if nom else None
            if nom and trouve is None:
                avertissements.append(f"{identifiant} : {champ} « {nom} » absente du référentiel")
            return trouve

        region = trouver(regions, None, "region")
        province = trouver(provinces, region.pk, "province") if region else None
        commune = trouver(communes, province.pk, "commune") if province else None
        champs = {
            nom: p[nom]
            for nom in ("nom", "categorie", "description", "source", "source_url", "statut")
            if p.get(nom)
        }
        if entree.get("geometry"):
            champs["longitude"], champs["latitude"] = entree["geometry"]["coordinates"]
        try:
            modifier(
                PointInteret(
                    identifiant=identifiant, region=region, province=province, commune=commune
                ),
                champs,
                user,
            )
        except ValidationError as erreur:
            raise ValidationError(f"{identifiant} : {'; '.join(erreur.messages)}") from erreur
        presents.add(identifiant)
        crees += 1
    return crees, ignores, avertissements


DEMO = [
    # Points sur des coordonnées rondes, sans rapport avec un lieu réel.
    ("demo-poi-1", "Administration fictive A", "administration", 32.0, -6.0),
    ("demo-poi-2", "Centre social fictif B", "social", 31.0, -8.0),
    ("demo-poi-3", "Centre de formation fictif C", "formation", 33.0, -7.0),
    ("demo-poi-4", "Service fictif D, sans position", "service", None, None),
]


@transaction.atomic
def creer_demo():
    """Crée les POI fictifs manquants. Refusé hors d'une base de démonstration."""
    if not en_demonstration():
        raise ValidationError("Données fictives réservées à DATA_ORIGIN=demo.")
    crees = 0
    for identifiant, nom, categorie, latitude, longitude in DEMO:
        if PointInteret.objects.filter(identifiant=identifiant).exists():
            continue
        modifier(
            PointInteret(identifiant=identifiant),
            {
                "nom": f"[FICTIF] {nom}",
                "categorie": categorie,
                "source": "Donnée fictive de démonstration",
                "latitude": latitude,
                "longitude": longitude,
            },
        )
        crees += 1
    return crees
