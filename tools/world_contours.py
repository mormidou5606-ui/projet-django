"""Build Moroccan 250 m isolines from atlas.bin. Requires numpy and contourpy."""
from pathlib import Path
import json
import numpy as np
import contourpy

src = Path(__file__).resolve().parents[1] / 'frontend/src'
grid = np.fromfile(src / 'features/cartographie/data/atlas.bin', dtype='<i2').reshape(1792,1792)
# Atlas cells are Web Mercator samples at zoom 7, starting at tile 57,50.
generator = contourpy.contour_generator(z=grid)
features = []
for level in range(250, int(grid.max()) + 1, 250):
    paths = []
    for line in generator.lines(level):
        if len(line) < 3:
            continue
        x, y = (line + 0.5).T / 256
        lon = (x - 7) * 360 / 128
        lat = np.degrees(np.arctan(np.sinh((14-y)*np.pi/64)))
        paths.append(np.column_stack([lon,lat]).round(5).tolist())
    if paths:
        features.append(dict(type='Feature', properties=dict(m=level),
            geometry=dict(type='MultiLineString', coordinates=paths)))
output = src / 'features/cartographie/data/contours.geojson'
output.write_text(json.dumps(dict(type='FeatureCollection', features=features),
                             separators=(',', ':')), encoding='utf8')
print(len(features),output.stat().st_size)
