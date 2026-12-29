"""Prepare geographic extracts. Sources and licences: frontend/public/assets/sources-maroc.html."""

import json, zipfile, re, requests, tempfile
from pathlib import Path
from shapely.geometry import shape, box, mapping

root = Path(__file__).resolve().parents[1] / "frontend"
out = root / "src/features/cartographie/data"
out.mkdir(parents=True, exist_ok=True)
tmp = Path(tempfile.gettempdir())
ne = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_"


def download(key, url):
    path = tmp / key
    if not path.exists():
        resp = requests.get(url, timeout=60)
        resp.raise_for_status()
        path.write_bytes(resp.content)
    return path


def natural(key, layer):
    return json.loads(
        download("marworld" + str(key), ne + layer + ".geojson").read_bytes()
    )["features"]


def store(name, obj):
    path = out / name
    path.write_text(
        json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
    )
    print(
        name,
        len(obj.get("features", [])) if isinstance(obj, dict) else len(obj),
        path.stat().st_size,
    )


def save(name, features):
    store(name + ".geojson", dict(type="FeatureCollection", features=features))


def label(p):
    return {lang: p.get("name_" + lang) or p.get("name") for lang in ["en", "fr", "ar"]}


places = []


def add(point, kind, names, detail="", rank=8):
    if not point.is_empty:
        places.append(
            [
                *map(lambda n: round(n, 5), point.coords[0][:2]),
                kind,
                names["fr"],
                names["ar"],
                names["en"],
                detail,
                rank,
            ]
        )


communes = []
for j in range(1, 13):
    path = download(
        "morloc" + str(j),
        "https://communes.pages.dev/data/v1/geometry/%02d.geojson" % j,
    )
    for f in json.loads(path.read_bytes())["features"]:
        p = f["properties"]
        if not f["geometry"]:
            continue
        add(
            shape(f["geometry"]).representative_point(),
            "commune",
            dict(fr=p["name_fr"], ar=p["name_ar"], en=p["name_fr"]),
            p["code"],
            9,
        )
        communes.append(f)
save("communes", communes)
countries = natural(6, "110m_admin_0_countries")
for f in countries:
    p = {k.lower(): v for k, v in f["properties"].items()}
    f["properties"] = label(p)
    add(shape(f["geometry"]).representative_point(), "country", label(p), "", 2)
save("land", countries)
for f in natural(19, "10m_populated_places"):
    p = {k.lower(): v for k, v in f["properties"].items()}
    add(
        shape(f["geometry"]),
        "city",
        label(p),
        " · ".join(filter(None, [p.get("adm1name"), p["adm0name"]])),
        3 if p["adm0cap"] else max(4, min(8, int(p["min_zoom"] or 6))),
    )
rivers = []
for f in natural(5, "10m_rivers_lake_centerlines"):
    g = shape(f["geometry"]).intersection(box(-17.5, 20.5, -0.9, 36.1))
    if not g.is_empty and g.length > 0:
        n = label(f["properties"])
        rivers.append(dict(type="Feature", properties=n, geometry=mapping(g)))
        if n["fr"]:
            add(g.interpolate(0.5, normalized=True), "river", n)
save("rivers", rivers)
for f in natural(11, "10m_geography_regions_polys"):
    p = {k.lower(): v for k, v in f["properties"].items()}
    if p["name"] in ("Moyen Atlas", "Er Rif", "Anti Atlas", "HAUT ATLAS"):
        add(shape(f["geometry"]).representative_point(), "mountain", label(p), "", 5)
z = zipfile.ZipFile(
    download("morloc13", "https://download.geonames.org/export/dump/MA.zip")
)
from shapely.geometry import Point

for line in z.read("MA.txt").decode().splitlines():
    r = line.split("\t")
    if r[7] in ("DAM", "VAL"):
        ar = next((v for v in r[3].split(",") if re.search("[\u0600-\u06ff]", v)), r[1])
        add(
            Point(float(r[5]), float(r[4])),
            "dam" if r[7] == "DAM" else "valley",
            dict(en=r[1], fr=r[1], ar=ar),
            r[0],
            7,
        )
# Representative points are for navigation, not the seats of government.
for f in json.loads((root / "src/features/cartographie/data/provinces.json").read_bytes())["features"]:
    name = f["properties"]["name"]
    names = re.split(r"(?=[\u0600-\u06ff])", name, maxsplit=1)
    fr = names[0].strip() or name
    add(
        shape(f["geometry"]).representative_point(),
        "province",
        dict(fr=fr, ar=names[-1].strip() or fr, en=fr),
        "ADM2",
        7,
    )
store("places.json", places)
store(
    "quakes.json",
    json.loads(
        download(
            "marworld12",
            "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson",
        ).read_bytes()
    ),
)
