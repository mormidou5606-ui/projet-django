"""Save one dated public model run as a fallback for a disconnected presentation."""

from pathlib import Path
import json, time, requests

root = Path(__file__).resolve().parents[1] / "frontend/src"


def read(p):
    return json.loads((root / p).read_text("utf8"))


net = read("weather/network.json")
points = [(v["lat"], v["lng"]) for v in read("assets/region_labels.json")] + net[
    "extra"
]
params = dict(
    latitude=",".join(str(p[0]) for p in points),
    longitude=",".join(str(p[1]) for p in points),
    hourly=",".join(net["fields"]),
    timeformat="unixtime",
    past_days=2,
    forecast_days=7,
)
r = requests.get("https://api.open-meteo.com/v1/forecast", params=params, timeout=45)
r.raise_for_status()
data = r.json()
assert len(data) == len(points) and all(
    len(p["hourly"]["time"]) == 216
    and all(len(p["hourly"][f]) == 216 and None not in p["hourly"][f] for f in net["fields"])
    for p in data
)
(root / "weather/snapshot.json").write_text(
    json.dumps(dict(at=int(time.time() * 1000), rows=data), separators=(",", ":")),
    encoding="utf8",
)
print(len(data), "points", len(r.content))
