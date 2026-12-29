import { useEffect, useRef } from 'react'
import { createArcsLayer } from '../layers/arcs3d.js'
import { empty } from '../layers/style.js'

// Zones des missions, liaisons avec leur unité et mesure en cours.
export function useOperations(map, { zones, liaisons, measure, tilt }) {
  useEffect(() => {
    map?.getSource('gm-zones')?.setData(zones || empty)
  }, [map, zones])
  useEffect(() => {
    map?.getSource('gm-liaisons')?.setData(liaisons || empty)
  }, [map, liaisons])
  // En vue 3D, les liaisons s'élèvent en arc au-dessus du relief.
  const arcs = useRef(null)
  useEffect(() => {
    if (!map || !tilt) return
    arcs.current = createArcsLayer()
    map.addLayer(arcs.current)
    map.setLayoutProperty('gm-liaisons', 'visibility', 'none')
    return () => {
      arcs.current = null
      if (!map.style) return // carte déjà retirée
      map.removeLayer('gm-liaisons-3d')
      map.setLayoutProperty('gm-liaisons', 'visibility', 'visible')
    }
  }, [map, tilt])
  useEffect(() => {
    arcs.current?.setLiaisons(liaisons || empty)
  }, [map, tilt, liaisons])
  useEffect(() => {
    const pts = measure || []
    map?.getSource('gm-measure')?.setData({
      type: 'FeatureCollection',
      features: [
        ...pts.map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })),
        ...(pts.length > 1 ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: pts.map((p) => [p.lng, p.lat]) } }] : []),
      ],
    })
  }, [map, measure])
}
