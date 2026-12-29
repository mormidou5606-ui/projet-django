// Cadre commun aux cartes : le Maroc au centre, les pays voisins en retrait (voisinage.js).
// L'aplat `voile` reste dessous : il sert au fond « Plan » et si l'image des voisins ne charge pas.
// voisins.geojson est produit par tools/voisins.py et ne recouvre aucune des 12 régions.
import voisinsUrl from '../data/voisins.geojson?url'

export { voisinsUrl }
// [ouest, sud], [est, nord] : l'utilisateur ne peut pas s'éloigner davantage.
// Sur un écran étroit, il faut plus de marge en hauteur pour voir le Maroc entier au-dessus du panneau.
export const BORNES =
  globalThis.innerWidth <= 760
    ? [
        [-34, 0],
        [16, 55],
      ]
    : [
        [-32, 14],
        [14, 42],
      ]
// Emprise des 12 régions, à centrer dans la partie visible de la carte.
export const MAROC = [
  [-17.2, 20.7],
  [-0.9, 36],
]
export const ZOOM_MIN = 3.2
export const MER = '#091219'
export const TERRE = '#222d38'
const TRAIT = '#ffffff'

export const voile = {
  source: { type: 'geojson', data: voisinsUrl },
  layers: [
    {
      id: 'voisins-mer',
      type: 'fill',
      source: 'voisins',
      filter: ['==', ['get', 'nature'], 'mer'],
      paint: { 'fill-color': MER, 'fill-opacity': ['get', 'opacite'], 'fill-antialias': false },
    },
    {
      id: 'voisins-terre',
      type: 'fill',
      source: 'voisins',
      filter: ['==', ['get', 'nature'], 'terre'],
      paint: { 'fill-color': TERRE, 'fill-antialias': false },
    },
  ],
}
// Frontière du Maroc, puis limites des régions. De près, le fond de carte prend le relais pour la frontière.
const trace = (id, nature, paint, maxzoom = 24) => ({ id, type: 'line', source: 'voisins', maxzoom, filter: ['==', ['get', 'nature'], nature], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint })
export const regions = trace('regions', 'region', { 'line-color': TRAIT, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.9, 9, 1.8], 'line-opacity': 0.75 })
export const contour = [
  trace('contour-ombre', 'contour', { 'line-color': '#04101a', 'line-width': 6, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.6, 12, 0] }, 12),
  trace('contour', 'contour', { 'line-color': TRAIT, 'line-width': 2.6, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 9, 1, 12, 0] }, 12),
]
// Le fond « Plan » est clair : voisins pâles et limites foncées.
const COULEURS = {
  sombre: { mer: MER, terre: TERRE, region: TRAIT, contour: TRAIT, ombre: '#04101a' },
  clair: { mer: '#a9c8d8', terre: '#e4e4df', region: '#4d6b5c', contour: '#1f5a3d', ombre: '#ffffff' },
}
export function teinter(map, clair) {
  const c = COULEURS[clair ? 'clair' : 'sombre']
  map.setPaintProperty('voisins-mer', 'fill-color', c.mer)
  map.setPaintProperty('voisins-terre', 'fill-color', c.terre)
  map.setPaintProperty('regions', 'line-color', c.region)
  map.setPaintProperty('contour', 'line-color', c.contour)
  map.setPaintProperty('contour-ombre', 'line-color', c.ombre)
}
export const styleLeaflet = ({ properties: { nature, opacite } }) => ({
  stroke: ['contour', 'region'].includes(nature),
  color: TRAIT,
  weight: nature === 'contour' ? 2.6 : 1,
  fill: ['mer', 'terre'].includes(nature),
  fillColor: nature === 'mer' ? MER : TERRE,
  fillOpacity: opacite,
})
