"""Sample the same public UTC model grid as the globe's online layer."""

from pathlib import Path
import requests, time, json

points = [(lat, lon) for lat in range(75, -76, -25) for lon in range(-180, 180, 30)]
fields = [
    "temperature_2m",
    "wind_speed_10m",
    "wind_direction_10m",
    "cloud_cover",
    "precipitation",
    "relative_humidity_2m",
    "pressure_msl",
]
q = dict(
    latitude=",".join(str(a) for a, b in points),
    longitude=",".join(str(b) for a, b in points),
    hourly=",".join(fields),
    timeformat="unixtime",
    past_days=2,
    forecast_days=3,
)
res = requests.get("https://api.open-meteo.com/v1/forecast", params=q, timeout=75)
res.raise_for_status()
rows = res.json()
assert len(rows) == 84 and all(
    len(r["hourly"][k]) == 120 and None not in r["hourly"][k]
    for r in rows
    for k in fields
)
p = Path(__file__).resolve().parents[1] / "frontend/src/world"
p.mkdir(exist_ok=True)
(p / "fallback.json").write_text(
    json.dumps(dict(at=int(time.time() * 1000), rows=rows), separators=(",", ":")),
    encoding="utf8",
)
print(len(rows), len(res.content))
