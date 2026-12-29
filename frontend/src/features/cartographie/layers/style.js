// Style de la carte principale : sources, fonds et calques, tous présents dès le départ.
import landUrl from '../data/land.geojson?url'
import riversUrl from '../data/rivers.geojson?url'
import provinces from '../data/provinces.json'
import { contour, regions, voile } from '../utils/cadre.js'
import { voisinage } from './voisinage.js'
import { plan } from './plan.js'

export const empty = { type: 'FeatureCollection', features: [] }
const tile = (tiles, maxzoom, attribution) => ({
  type: 'raster',
  tiles: [tiles],
  tileSize: 256,
  maxzoom,
  attribution,
})
export const source = (data) => ({ type: 'geojson', data })
const raster = (id, src) => ({
  id,
  type: 'raster',
  source: src || id,
  paint: { 'raster-fade-duration': 200 },
})
export function style() {
  const layer = (id, type, paint, minzoom = 0, src = id) => ({
    id,
    type,
    source: src,
    minzoom,
    paint,
  })
  return {
    version: 8,
    sprite: plan.sprite,
    glyphs: plan.glyphs,
    // Carte plane : `maxBounds` n'est pas respecté sur un globe.
    projection: { type: 'mercator' },
    sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 7, 0] },
    sources: {
      land: source(landUrl),
      satellite: tile(
        'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        18,
        'Esri · Maxar · Earthstar Geographics',
      ),
      // Esri reference overlay: place names over the satellite view
      names: tile(
        'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        18,
        'Esri',
      ),
      ...plan.sources,
      topo: tile(
        'https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
        15,
        '© OpenTopoMap · OSM · SRTM',
      ),
      voisins: voile.source,
      voisinage: voisinage.source,
      provinces: source(provinces),
      rivers: source(riversUrl),
      dem: {
        type: 'raster-dem',
        tiles: [
          'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
        ],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 12,
        attribution: 'Mapzen · AWS',
      },
      quakes: source({ type: 'FeatureCollection', features: [] }),
    },
    layers: [
      {
        id: 'sea',
        type: 'background',
        paint: { 'background-color': '#103956' },
      },
      layer('land', 'fill', { 'fill-color': '#39695f' }),
      { ...raster('satellite'), layout: { visibility: 'none' } },
      // Place names from zoom 8; below that the app draws its own labels
      { ...raster('names'), minzoom: 8, layout: { visibility: 'none' } },
      ...plan.layers,
      { ...raster('topo'), layout: { visibility: 'none' } },
      {
        id: 'shade',
        type: 'hillshade',
        source: 'dem',
        layout: { visibility: 'none' },
        paint: {
          'hillshade-exaggeration': 0.48,
          'hillshade-shadow-color': '#142f43',
          'hillshade-highlight-color': '#fff4d3',
        },
      },
      {
        ...layer(
          'border',
          'line',
          { 'line-width': 0.8, 'line-color': '#e0f1ff', 'line-opacity': 0.36 },
          0,
          'land',
        ),
        maxzoom: 4,
      },
      ...voile.layers,
      { ...voisinage.layer, layout: { visibility: 'none' } },
      regions,
      ...contour,
      layer(
        'provinces',
        'line',
        {
          'line-width': 0.85,
          'line-color': '#ffedbf',
          'line-dasharray': [4, 2],
        },
        5,
      ),
      layer('rivers', 'line', { 'line-width': 2, 'line-color': '#59caff' }, 5),

      layer('quakes', 'circle', {
        'circle-color': '#f68c43',
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['get', 'mag'],
          4,
          3,
          8,
          12,
        ],
        'circle-stroke-width': 1,
        'circle-stroke-color': '#ffe6bc',
        'circle-opacity': 0.8,
      }),
    ],
  }
}
