import { useEffect } from 'react'
import * as ml from '../services/maplibre.js'
import { montrerPlan } from '../layers/plan.js'
import { teinter } from '../utils/cadre.js'
import { ZOOM_VISIBLE } from '../utils/echelle.js'
import { ZOOM_ZONE, cadrer, pres } from '../utils/vue.js'

// Fond de carte : plan ou satellite.
export function useFond(carte, satellite) {
  useEffect(() => {
    if (!carte) return
    for (const id of ['satellite', 'noms', 'voisinage']) carte.map.setLayoutProperty(id, 'visibility', satellite ? 'visible' : 'none')
    montrerPlan(carte.map, !satellite)
    teinter(carte.map, !satellite)
  }, [carte, satellite])
}

// Position de la mission.
export function useEpingle(carte, position, label) {
  const { lat, lng } = position || {}
  useEffect(() => {
    if (!carte || lat === undefined || !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return
    const { map } = carte
    const epingle = new ml.Marker({ color: '#1f5a3d' }).setLngLat([lng, lat]).addTo(map)
    if (label) epingle.getElement().title = label
    // S'approche si la position a été choisie de loin ou saisie hors de la vue.
    if (map.getZoom() < 10 || !map.getBounds().contains([lng, lat])) map.easeTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 12), duration: 700 })
    return () => epingle.remove()
  }, [carte, lat, lng, label])
}

// Élément choisi, même avant la fin du chargement : si la position est connue, on y va directement.
export function useApproche(carte, outil, { zone, position }) {
  useEffect(() => {
    if (!carte || !outil) return
    if (outil.zone) {
      const { map } = carte
      const centre = zone.length ? cadrer(zone).getCenter() : position
      // De trop loin ou de trop près, on ne voit pas le secteur à entourer.
      if (centre && (map.getZoom() < ZOOM_ZONE - 1 || map.getZoom() > ZOOM_VISIBLE)) map.flyTo({ center: [centre.lng, centre.lat], zoom: ZOOM_ZONE, pitch: 0, duration: 700 })
    } else if (position && !outil.points && carte.map.getZoom() < ZOOM_VISIBLE) carte.map.flyTo({ ...pres(position), duration: 1500 })
  }, [carte, outil]) // eslint-disable-line react-hooks/exhaustive-deps
}
