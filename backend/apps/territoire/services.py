"""Référentiel territorial : régions, provinces et communes."""

import json

from django.conf import settings
from django.contrib.gis.geos import GEOSGeometry, MultiPolygon
from django.db import transaction

from common.modeles import cle_nom

from .models import Commune, Province, Region

TERRITOIRE = settings.BASE_DIR.parent / "frontend/src/features/missions/data/territoire.json"
CONTOURS = settings.BASE_DIR.parent / "frontend/src/features/cartographie/data/communes.geojson"
# Orthographe des contours, puis celle du référentiel, quand elles diffèrent.
ALIAS_COMMUNES = {"taroudannt": "taroudant"}


@transaction.atomic
def importer_territoire(chemin=TERRITOIRE):
    """Ajoute les régions, provinces et communes manquantes. Renvoie le nombre d'ajouts."""
    avant = [m.objects.count() for m in (Region, Province, Commune)]
    for r in json.loads(chemin.read_text(encoding="utf-8")):
        region, _ = Region.objects.get_or_create(code=r["code"], defaults={"nom": r["name"]})
        for p in r["provinces"]:
            province, _ = Province.objects.get_or_create(
                code=p["code"], defaults={"nom": p["name"], "region": region}
            )
            Commune.objects.bulk_create(
                [Commune(nom=nom, province=province) for nom in p["communes"]],
                ignore_conflicts=True,
            )
    apres = [m.objects.count() for m in (Region, Province, Commune)]
    return [b - a for a, b in zip(avant, apres)]


def _multipolygone(geometrie):
    """Géométrie valide, réduite à ses surfaces."""
    g = GEOSGeometry(json.dumps(geometrie), srid=4326)
    if not g.valid:
        g = g.make_valid()
    surfaces = [g] if g.geom_type == "Polygon" else [p for p in g if p.geom_type == "Polygon"]
    if not surfaces:  # make_valid peut ranger un MultiPolygon dans une collection.
        surfaces = [p for m in g if m.geom_type == "MultiPolygon" for p in m]
    return MultiPolygon(surfaces, srid=4326)


@transaction.atomic
def importer_contours(chemin=CONTOURS):
    """Remplit les contours vides des communes. Renvoie (remplis, absents du référentiel).

    Le code d'une commune commence par celui de sa province : « 01.051.01.05 ».
    """
    communes = {
        (c.province.code, cle_nom(c.nom)): c for c in Commune.objects.select_related("province")
    }
    remplis, absents = [], []
    for f in json.loads(chemin.read_text(encoding="utf-8"))["features"]:
        p = f["properties"]
        nom = cle_nom(p["name_fr"])
        commune = communes.get((p["code"][:6], ALIAS_COMMUNES.get(nom, nom)))
        if commune is None:
            absents.append(f"{p['code']} {p['name_fr']}")
        elif commune.contour is None:
            commune.contour = _multipolygone(f["geometry"])
            remplis.append(commune)
    Commune.objects.bulk_update(remplis, ["contour"], batch_size=200)
    return len(remplis), absents
