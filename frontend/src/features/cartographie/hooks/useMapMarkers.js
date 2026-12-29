import { useEffect, useRef } from 'react'
import * as ml from '../services/maplibre.js'
import { createMarker } from '../layers/markers.js'

// Lieu choisi par un clic ou une recherche.
export function usePin(map, pin) {
  useEffect(() => {
    if (!map || !pin) return
    const el = document.createElement('div')
    el.className = 'eg-pin'
    el.style.width = el.style.height = '18px'
    const marker = new ml.Marker({ element: el })
      .setLngLat([pin.lng, pin.lat])
      .addTo(map)
    return () => marker.remove()
  }, [map, pin])
}

// Repères HTML (missions, unités, points d'intérêt, repères personnels).
export function useMarkers(map, markers, onMarker) {
  const latest = useRef({ markers, onMarker })
  useEffect(() => {
    latest.current = { markers, onMarker }
  })
  const markKey = JSON.stringify((markers || []).map((k) => [k.id, k.lat, k.lng, k.label, k.active, k.modele, k.color, k.dim]))
  useEffect(() => {
    if (!map) return
    const list = (latest.current.markers || []).map((k) => createMarker(map, k, (x) => latest.current.onMarker?.(x)))
    return () => list.forEach((mk) => mk.remove())
  }, [map, markKey])
}

// Popup d'un repère : MapLibre gère la position, React le contenu.
export function usePopup(map, popup, bubble, onClose) {
  const latest = useRef(onClose)
  useEffect(() => {
    latest.current = onClose
  })
  const { id: popupId, lat: popupLat, lng: popupLng } = popup || {}
  useEffect(() => {
    if (!map || !popupId) return
    const box = new ml.Popup({ offset: 18, maxWidth: '300px', closeOnClick: false, className: 'gm-popup' })
      .setLngLat([popupLng, popupLat])
      .setDOMContent(bubble)
      .addTo(map)
    const closed = () => latest.current?.()
    box.on('close', closed)
    return () => {
      box.off('close', closed)
      box.remove()
    }
  }, [map, bubble, popupId, popupLat, popupLng])
}
