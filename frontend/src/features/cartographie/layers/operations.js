import { ZOOM_LIAISON } from '../utils/echelle.js'
import { empty, source } from './style.js'

// Calques opérationnels : zones des missions, liaisons avec leur unité et tracé de mesure.
export function addOperations(m) {
  m.addSource('gm-zones', source(empty))
  m.addLayer({ id: 'gm-zones-fill', type: 'fill', source: 'gm-zones', paint: { 'fill-color': ['get', 'couleur'], 'fill-opacity': ['get', 'opacite'] } })
  m.addLayer({ id: 'gm-zones-line', type: 'line', source: 'gm-zones', paint: { 'line-color': ['get', 'couleur'], 'line-width': ['get', 'trait'] } })
  m.addSource('gm-liaisons', source(empty))
  m.addLayer({ id: 'gm-liaisons', type: 'line', source: 'gm-liaisons', maxzoom: ZOOM_LIAISON, layout: { 'line-cap': 'butt' }, paint: { 'line-color': ['get', 'couleur'], 'line-opacity': ['get', 'opacite'], 'line-width': ['get', 'trait'], 'line-dasharray': [3, 2] } })
  m.addSource('gm-measure', source(empty))
  m.addLayer({ id: 'gm-measure-line', type: 'line', source: 'gm-measure', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#ffffff', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } })
  m.addLayer({ id: 'gm-measure-dots', type: 'circle', source: 'gm-measure', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 5, 'circle-color': '#1f5a3d', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } })
}
