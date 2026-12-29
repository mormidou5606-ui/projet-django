"""Rebuild public geographical assets only. No connection to Django."""

import datetime, json, tempfile, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import requests
from PIL import Image
import numpy as np
from shapely.geometry import shape, mapping
from shapely import contains_xy

out = Path(__file__).resolve().parents[1] / "frontend/src/features/cartographie/data"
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
    for f in load(out / "morocco_regions.json")["features"]:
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
    for f in load(out / "morocco_regions.json")["features"]:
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


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as pool:
        jobs = [pool.submit(task) for task in [terrain, province]]
        for job in jobs:
            if job.exception():
                print(job.exception(), flush=True)
        for job in jobs:
            job.result()
