"""Rebuild public geographical assets only. No connection to Django."""

import datetime, json, tempfile, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from statistics import mean
import requests
from PIL import Image
import numpy as np
from shapely.geometry import shape, mapping
from shapely import contains_xy

src = Path(__file__).resolve().parents[1] / "frontend/src"
out = src / "geo/data"
cache = Path(tempfile.gettempdir()) / "atlas-ma-2026"
cache.mkdir(exist_ok=True)


def get(name, url):
    path = cache / name
    if path.exists():
        return path
    for i in range(3):
        try:
            r = requests.get(url, timeout=40)
            r.raise_for_status()
            path.write_bytes(r.content)
            return path
        except requests.RequestException:
            if i == 2:
                raise
            time.sleep(2 + i)


def load(p):
    return json.loads(p.read_text(encoding="utf8"))


def save(name, obj):
    (out / name).write_text(
        json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
    )


def province():
    index = load(
        get("adm.json", "https://www.geoboundaries.org/api/current/gbOpen/MAR/ADM2/")
    )
    assert index["boundaryID"] == "MAR-ADM2-96644757"
    data = load(get("adm2.json", index["simplifiedGeometryGeoJSON"]))
    assert len(data["features"]) == 75
    for f in data["features"]:
        f["geometry"] = mapping(shape(f["geometry"]).simplify(0.006))
        f["properties"] = {"name": f["properties"]["shapeName"]}
    save("provinces.json", data)
    print("provinces", flush=True)


def weather(i):
    site = load(src / "assets/region_labels.json")[i]
    url = "https://archive-api.open-meteo.com/v1/archive?latitude={lat}&longitude={lng}&start_date=2024-01-01&end_date=2025-12-31&daily=temperature_2m_mean,precipitation_sum&models=era5".format(
        **site
    )
    data = load(get(f"era{i}.json", url))
    d = data["daily"]
    assert len(d["time"]) == 731
    months = {}
    for k, day in enumerate(d["time"]):
        t, p = months.setdefault(day[:7], ([], []))
        t.append(d["temperature_2m_mean"][k])
        p.append(d["precipitation_sum"][k])
    return dict(
        lat=data["latitude"],
        lon=data["longitude"],
        months={
            m: [round(mean(t), 1), round(sum(p), 1)] for m, (t, p) in months.items()
        },
    )


def climate():
    with ThreadPoolExecutor(2) as pool:
        save("climate.json", list(pool.map(weather, range(12))))
    print("climate", flush=True)


def height(pair):
    x, y = pair
    p = get(
        f"t{x}-{y}.png",
        f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/7/{x}/{y}.png",
    )
    rgb = np.array(Image.open(p).convert("RGB"), dtype=float)
    return np.round(rgb[:, :, 0] * 256 + rgb[:, :, 1] + rgb[:, :, 2] / 256 - 32768)


def terrain():
    pairs = [(x, y) for y in range(50, 57) for x in range(57, 64)]
    with ThreadPoolExecutor(4) as pool:
        tiles = list(pool.map(height, pairs))
    z = np.block([tiles[i : i + 7] for i in range(0, 49, 7)])
    (out / "atlas.bin").write_bytes(z.astype("<i2").tobytes())
    lon = (57 + (np.arange(z.shape[1]) + 0.5) / 256) / 128 * 360 - 180
    lat = np.degrees(
        np.arctan(
            np.sinh(np.pi * (1 - 2 * (50 + (np.arange(z.shape[0]) + 0.5) / 256) / 128))
        )
    )
    stats = {}
    for f in load(src / "assets/morocco_regions.json")["features"]:
        polygon = shape(f["geometry"])
        mask = contains_xy(polygon, lon[None, :], lat[:, None])
        values = z[mask]
        stats[f["properties"]["shapeISO"]] = dict(
            avg=round(
                np.average(
                    values, weights=np.cos(np.radians(lat[mask.nonzero()[0]])) ** 2
                )
            ),
            low=int(values.min()),
            high=int(values.max()),
            samples=len(values),
        )
    # Mercator scale varies with latitude.
    spacing = 40075016.686 / 32768 * np.cos(np.radians(lat[:, None]))
    dy, dx = np.gradient(z)
    slope = np.degrees(np.arctan(np.hypot(dx, dy) / spacing))
    shading = np.clip(1 + (dx + dy) / spacing * 2, 0.52, 1.25)

    def colors(values, steps, palette):
        return np.stack([np.interp(values, steps, c) for c in zip(*palette)], axis=-1)

    land = colors(
        z,
        [0, 350, 900, 1700, 2500, 3600],
        [
            (46, 108, 87),
            (100, 153, 107),
            (205, 189, 137),
            (181, 133, 95),
            (125, 96, 84),
            (245, 241, 226),
        ],
    )
    land = np.where((z < 0)[:, :, None], [25, 58, 81], land * shading[:, :, None])
    Image.fromarray(np.clip(land, 0, 255).astype("uint8")).save(out / "elevation.png")
    contours = z // 250
    lines = (
        (np.diff(contours, axis=0, prepend=contours[:1]) != 0)
        | (np.diff(contours, axis=1, prepend=contours[:, :1]) != 0)
    ) & (z > 5)
    overlay = np.zeros((*z.shape, 4), dtype="uint8")
    overlay[lines] = [53, 32, 17, 180]
    Image.fromarray(overlay).save(out / "contours.png")
    hills = colors(
        slope,
        [0, 5, 15, 30],
        [(59, 137, 125), (207, 192, 97), (222, 119, 57), (144, 36, 62)],
    )
    overlay[:, :, :3] = hills.astype("uint8")
    overlay[:, :, 3] = np.where(z > 0, 210, 0)
    Image.fromarray(overlay).save(out / "slopes.png")
    for f in load(src / "assets/morocco_regions.json")["features"]:
        mask = contains_xy(shape(f["geometry"]), lon[None, :], lat[:, None]) & (z > 0)
        region = stats[f["properties"]["shapeISO"]]
        region["slope"] = round(float(slope[mask].mean()), 2)
        region["p90"] = round(float(np.percentile(z[mask], 90)))
        region["p10"] = round(float(np.percentile(z[mask], 10)))
    save(
        "terrain.json",
        dict(
            regions=stats,
            prepared=str(datetime.date.today()),
            width=z.shape[1],
            left=57,
            top=50,
            zoom=7,
        ),
    )
    print("terrain", z.shape, z.max(), flush=True)


def vegetation():
    import xml.etree.ElementTree as ET

    palette = ET.parse(
        get(
            "palette.xml",
            "https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_L3_NDVI.xml",
        )
    )
    lookup = {}
    for entry in palette.iter("ColorMapEntry"):
        if entry.get("transparent") == "false":
            rgb = tuple(map(int, entry.get("rgb").split(",")))
            bounds = entry.get("value")[1:-1].split(",")
            if len(bounds) == 2 and all("INF" not in v.upper() for v in bounds):
                lookup[rgb] = mean(map(float, bounds))
    grids = []
    for year in (2023, 2024):
        unit = 40075016.68557849 / 128
        bbox = ",".join(str(unit * n) for n in [-7, 7, 0, 14])
        url = f"https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=MODIS_Terra_L3_NDVI_Monthly&STYLES=&SRS=EPSG:3857&BBOX={bbox}&WIDTH=896&HEIGHT=896&FORMAT=image/png&TRANSPARENT=TRUE&TIME={year}-04-01"
        image = Image.open(get(f"ndvi{year}.png", url)).convert("RGBA")
        assert image.size == (896, 896) and len(image.getcolors(1000000)) > 5
        image.save(out / f"ndvi{year}.png")
        colors, idx = np.unique(
            np.asarray(image).reshape(-1, 4), axis=0, return_inverse=True
        )
        values = np.array(
            [
                lookup.get(tuple(c[:3]), np.nan) if c[3] == 255 else np.nan
                for c in colors
            ]
        )
        grids.append(values[idx].reshape(896, 896))
    a, b = grids
    lon = (57 + (np.arange(896) + 0.5) / 128) / 128 * 360 - 180
    lat = np.degrees(
        np.arctan(np.sinh(np.pi * (1 - 2 * (50 + (np.arange(896) + 0.5) / 128) / 128)))
    )
    stats = {}
    for f in load(src / "assets/morocco_regions.json")["features"]:
        mask = contains_xy(shape(f["geometry"]), lon[None, :], lat[:, None])
        valid = mask & np.isfinite(a) & np.isfinite(b)
        assert valid.any()
        stats[f["properties"]["shapeISO"]] = [
            round(float(v[valid].mean()), 3) for v in grids
        ] + [int(valid.sum()), int(mask.sum())]
    save("vegetation.json", stats)
    delta = b - a
    overlay = np.zeros((896, 896, 4), dtype="uint8")
    overlay[delta >= 0.05] = [0, 182, 135, 225]
    overlay[delta <= -0.05] = [221, 100, 50, 225]
    Image.fromarray(overlay).save(out / "change.png")


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as pool:
        jobs = [pool.submit(task) for task in [terrain, climate, province, vegetation]]
        for job in jobs:
            if job.exception():
                print(job.exception(), flush=True)
        for job in jobs:
            job.result()
