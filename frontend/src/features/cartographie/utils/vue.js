// Cadrages et coordonnées communs aux cartes de position.
import { LngLatBounds } from 'maplibre-gl'
import { INCLINAISON, ZOOM_PRES } from './echelle.js'

export const ZOOM_ZONE = 14 // vue d'un quartier, pour tracer la zone
export const round = (n) => Number(n.toFixed(7))
export const point = (lngLat) => ({ lat: round(lngLat.lat), lng: round(lngLat.wrap().lng) })
export const pres = ({ lat, lng }) => ({ center: [lng, lat], zoom: ZOOM_PRES, pitch: INCLINAISON })
export const cadrer = (points) => points.reduce((b, p) => b.extend(p), new LngLatBounds(points[0], points[0]))
