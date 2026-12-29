import { useEffect } from 'react'
import communesUrl from '../data/communes.geojson?url'
import contours from '../data/contours.geojson?url'
import { montrerPlan } from '../layers/plan.js'
import { source } from '../layers/style.js'
import { teinter } from '../utils/cadre.js'

// Fond de carte et calques affichés. Courbes et communes ne sont chargées qu'à la demande.
export function useMapLayers(map, { base, layers, quakes, places }) {
  useEffect(() => {
    if (!map) return
    const show = (id, on) =>
      map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
    show('satellite', base === 'satellite')
    show('names', base === 'satellite' || base === 'google')
    montrerPlan(map, base === 'plan')
    show('topo', base === 'topo')
    show('voisinage', base !== 'plan')
    teinter(map, base === 'plan')
    show('regions', layers.regions)
    show('provinces', layers.admin)
    if (layers.lines && !map.getSource('lines')) {
      map.addSource('lines', { ...source(contours), tolerance: 0.6 })
      map.addLayer(
        {
          id: 'lines',
          type: 'line',
          source: 'lines',
          minzoom: 6,
          layout: { 'line-join': 'round' },
          paint: {
            'line-color': ['topo', 'plan'].includes(base) ? '#643616' : '#fff1c9',
            'line-width': [
              'case',
              ['==', ['%', ['get', 'm'], 1000], 0],
              1.45,
              0.75,
            ],
            'line-opacity': [
              'interpolate',
              ['linear'],
              ['zoom'],
              6,
              0.38,
              9,
              0.84,
            ],
          },
        },
        'voisins-mer',
      )
    }
    if (map.getLayer('lines')) {
      map.setPaintProperty(
        'lines',
        'line-color',
        ['topo', 'plan'].includes(base) ? '#643616' : '#fff1c9',
      )
      show('lines', layers.lines)
    }
    show('rivers', layers.hydro)
    show('quakes', layers.quakes)
    if (layers.admin && !map.getSource('communes')) {
      map.addSource('communes', source(communesUrl))
      map.addLayer({
        id: 'communes',
        type: 'line',
        source: 'communes',
        minzoom: 7,
        paint: {
          'line-width': 1,
          'line-color': '#b6c2ff',
          'line-opacity': 0.85,
        },
      })
    }
    if (map.getLayer('communes')) show('communes', layers.admin)
    show('shade', layers.terrain)
    if (quakes) map.getSource('quakes').setData(quakes)
    map.fire('move')
  }, [map, base, layers, quakes, places])
}
