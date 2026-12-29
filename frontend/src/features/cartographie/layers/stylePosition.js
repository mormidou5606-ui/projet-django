import { contour, regions, voile } from '../utils/cadre.js'
import { plan } from './plan.js'
import { voisinage } from './voisinage.js'

const ESRI = 'https://services.arcgisonline.com/ArcGIS/rest/services/'
const tuiles = (nom, attribution) => ({ type: 'raster', tiles: [`${ESRI}${nom}/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 18, attribution })
// Mêmes fonds que la carte principale : plan ou satellite, limites des 12 régions, puis les noms à partir du zoom 8.
export const STYLE = {
  version: 8,
  sprite: plan.sprite,
  glyphs: plan.glyphs,
  sources: {
    satellite: tuiles('World_Imagery', 'Esri · Maxar · Earthstar Geographics'),
    noms: tuiles('Reference/World_Boundaries_and_Places'),
    voisins: voile.source,
    voisinage: voisinage.source,
    ...plan.sources,
  },
  layers: [
    { id: 'satellite', type: 'raster', source: 'satellite', layout: { visibility: 'none' } },
    { id: 'noms', type: 'raster', source: 'noms', minzoom: 8, layout: { visibility: 'none' } },
    ...plan.layers,
    ...voile.layers,
    { ...voisinage.layer, layout: { visibility: 'none' } },
    regions,
    ...contour,
  ],
}
