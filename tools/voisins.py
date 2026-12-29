"""Voile de la carte : tout ce qui entoure le Maroc, sans détail.

Lit les communes, les 12 régions et les pays (Natural Earth) déjà présents dans le frontend,
et écrit frontend/src/features/cartographie/data/voisins.geojson :
- `mer`     : zones emboîtées, dont les opacités s'ajoutent en dégradé depuis la côte ;
- `terre`   : les pays voisins ;
- `contour` : le tracé du Maroc ;
- `region`  : les limites entre les 12 régions, sans la côte ni les frontières.
Aucune partie des 12 régions n'est recouverte.
"""

import json
from pathlib import Path

from shapely import make_valid, set_precision
from shapely.geometry import MultiLineString, box, mapping, shape
from shapely.ops import linemerge as line_merge, unary_union

DATA = Path(__file__).parent.parent / "frontend/src/features/cartographie/data"
CADRE = box(-45, 0, 30, 60)
MONDE = box(-180, -85, 180, 85)


def lire(chemin):
    return json.loads(chemin.read_text(encoding="utf-8"))["features"]


def union(entites):
    return unary_union([make_valid(shape(e["geometry"])) for e in entites])


communes = union(lire(DATA / "communes.geojson"))
regions = union(lire(DATA / "morocco_regions.json"))
# La petite marge ferme les interstices entre les deux sources.
maroc = unary_union([communes, regions]).buffer(0.01).buffer(-0.008).simplify(0.001)

pays = {e["properties"]["en"]: make_valid(shape(e["geometry"])) for e in lire(DATA / "land.geojson")}
national = unary_union([pays.pop("Morocco"), pays.pop("Western Sahara")])
voisins = unary_union([p for p in pays.values() if p.intersects(CADRE)]).intersection(CADRE)
voisins = voisins.buffer(0.04)
# Bandes laissées entre les deux tracés de frontière : rattachées au voisin.
restes = national.difference(maroc)
bandes = [r for r in getattr(restes, "geoms", [restes]) if r.intersects(voisins)]
terre = unary_union([voisins, *bandes]).difference(maroc)

# Zones emboîtées : leurs opacités s'ajoutent en un dégradé régulier vers le large.
PAS = 8
entites = [
    ("mer", 1 if i == PAS else 0.3, MONDE.difference(maroc.buffer(0.06 * i).simplify(0.004 * i)))
    for i in range(1, PAS + 1)
]
entites.append(("terre", 1, terre))
blocs = [b for b in getattr(maroc, "geoms", [maroc]) if b.area > 0.01]
entites.append(("contour", 1, MultiLineString([b.exterior for b in blocs])))

# Régions reconstituées à partir de leurs communes : mêmes tracés que le contour.
par_region = {}
for e in lire(DATA / "communes.geojson"):
    par_region.setdefault(e["properties"]["code"][:2], []).append(e)
assert len(par_region) == 12, sorted(par_region)
# Les communes ne se touchent pas parfaitement : la limite commune à deux régions est le bord
# de la première situé tout près de la seconde.
surfaces = [union(v).buffer(0.01).buffer(-0.01) for v in par_region.values()]
communs = []
for i, a in enumerate(surfaces):
    bord = MultiLineString([p.exterior for p in getattr(a, "geoms", [a]) if p.area > 0.01])
    communs += [bord.intersection(b.buffer(0.02)) for b in surfaces[i + 1 :]]
interieures = unary_union(communs).difference(maroc.boundary.buffer(0.02)).simplify(0.004)
morceaux = [m for m in getattr(line_merge(interieures), "geoms", []) if m.length > 0.05]
entites.append(("region", 1, MultiLineString(morceaux)))

contenu = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "properties": {"nature": nature, "opacite": opacite},
            "geometry": mapping(set_precision(forme, 0.0001)),
        }
        for nature, opacite, forme in entites
    ],
}
sortie = DATA / "voisins.geojson"
sortie.write_text(json.dumps(contenu, separators=(",", ":")), encoding="utf-8")
print(sortie.stat().st_size // 1024, "Ko ; Maroc :", [round(v, 2) for v in maroc.bounds])
print("Recouvrement du Maroc :", round(terre.intersection(maroc).area, 8))
