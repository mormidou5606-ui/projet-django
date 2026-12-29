import { useEffect, useRef, useState } from 'react'
import * as ml from '../services/maplibre.js'
import { dessinerZone } from '../layers/dessin.js'
import { createElementsLayer } from '../layers/elements3d.js'
import { STYLE } from '../layers/stylePosition.js'
import { BORNES, MAROC, ZOOM_MIN } from '../utils/cadre.js'
import { ZOOM_MAX, ZOOM_VISIBLE } from '../utils/echelle.js'
import { cadrer, pres } from '../utils/vue.js'
import { contourZone } from '../utils/zones.js'

// Crée la carte d'une position, cadrée sur ce que la mission contient à l'ouverture.
// `gestesRef` reçoit du composant { clic, outil, zone, poserZone } : les événements lisent toujours les derniers.
export function usePositionMap({ position, elements, zone, modifiable }) {
  const cadre = useRef(null)
  const hote = useRef(null)
  const gestesRef = useRef(null)
  const depart = useRef({ position, elements, zone })
  const [carte, setCarte] = useState(null)
  const [panne, setPanne] = useState(false)
  const [loin, setLoin] = useState(true)
  useEffect(() => {
    const { position: p, elements: [premier] = [], zone: tracee } = depart.current
    let map
    try {
      map = new ml.Map({
        container: hote.current,
        style: STYLE,
        ...(!p && !premier && { bounds: MAROC, fitBoundsOptions: { padding: 24 } }),
        ...(p && { center: [p.lng, p.lat], zoom: 12 }),
        ...(tracee.length > 2 && { center: undefined, zoom: undefined, bounds: cadrer(tracee), fitBoundsOptions: { padding: 70, maxZoom: 16 } }),
        ...(premier && { bounds: undefined }),
        ...(premier && pres({ lat: premier.latitude, lng: premier.longitude })),
        minZoom: ZOOM_MIN,
        maxZoom: ZOOM_MAX,
        maxBounds: BORNES,
        maxPitch: 80,
        attributionControl: { compact: true },
        renderWorldCopies: false,
        scrollZoom: modifiable,
        canvasContextAttributes: { antialias: true },
      })
    } catch {
      queueMicrotask(() => setPanne(true)) // sans WebGL : carte 2D
      return
    }
    map.addControl(new ml.NavigationControl({ visualizePitch: true }), 'top-right')
    map.addControl(new ml.FullscreenControl({ container: cadre.current }), 'top-right')
    if (modifiable) map.getCanvas().style.cursor = 'crosshair'
    const distance = () => setLoin(map.getZoom() < ZOOM_VISIBLE)
    distance()
    map.on('zoom', distance)
    map.on('click', (e) => gestesRef.current.clic(e))
    const dessiner = dessinerZone(map, gestesRef)
    map.on('mousedown', dessiner)
    map.on('touchstart', dessiner)
    // Sans attendre les images : les outils servent même avec une connexion lente.
    map.once('style.load', () => {
      map.addSource('zone', { type: 'geojson', data: contourZone([]) })
      map.addLayer({ id: 'zone-fond', type: 'fill', source: 'zone', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#3fae77', 'fill-opacity': 0.35 } })
      map.addSource('zone-suite', { type: 'geojson', data: contourZone([]) })
      map.addLayer({ id: 'zone-suite', type: 'line', source: 'zone-suite', paint: { 'line-color': '#1f5a3d', 'line-width': 2, 'line-dasharray': [2, 1.5] } })
      map.addLayer({ id: 'zone-trait', type: 'line', source: 'zone', paint: { 'line-color': '#3fae77', 'line-width': 2.5 } })
      const couche = createElementsLayer()
      map.addLayer(couche)
      setCarte({ map, couche })
    })
    return () => {
      setCarte(null)
      map.remove()
    }
  }, [modifiable])
  return { cadre, hote, gestesRef, carte, panne, loin }
}
