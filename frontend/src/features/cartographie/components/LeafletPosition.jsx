import { useEffect, useState } from 'react'
import { AttributionControl, CircleMarker, GeoJSON, MapContainer, Polygon, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { BORNES, MAROC, styleLeaflet, voisinsUrl } from '../utils/cadre.js'

const ESRI = 'https://services.arcgisonline.com/ArcGIS/rest/services/'
const inverser = (bornes) => bornes.map(([lng, lat]) => [lat, lng])
const round = (n) => Number(n.toFixed(6))

function Clicks({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: round(e.latlng.lat), lng: round(e.latlng.wrap().lng) }) })
  return null
}
// Recentre la carte quand la position est saisie au clavier.
function Follow({ lat, lng }) {
  const map = useMap()
  useEffect(() => {
    if (lat !== undefined && !map.getBounds().pad(-0.2).contains([lat, lng])) map.setView([lat, lng], Math.max(map.getZoom(), 11))
  }, [map, lat, lng])
  return null
}

export default function LeafletPosition({ position, label, color = '#1f5a3d', onPick, zone = [] }) {
  const [voisins, setVoisins] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    fetch(voisinsUrl, { signal: controller.signal })
      .then((r) => r.json())
      .then(setVoisins)
      .catch(() => {}) // sans ce fichier, la carte reste utilisable
    return () => controller.abort()
  }, [])
  return (
    <MapContainer
      {...(position ? { center: [position.lat, position.lng], zoom: 12 } : { bounds: inverser(MAROC) })}
      minZoom={4}
      maxBounds={inverser(BORNES)}
      attributionControl={false}
      scrollWheelZoom={Boolean(onPick)}
      style={{ height: 260, borderRadius: 10, border: '1px solid var(--border)', marginTop: 10, zIndex: 0, cursor: onPick ? 'crosshair' : undefined }}
    >
      {/* Comme la carte principale : fond satellite sans texte, limites des 12 régions, puis les noms à partir du zoom 8. */}
      <AttributionControl prefix={false} />
      <TileLayer url={ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}'} maxZoom={18} attribution="Esri · Maxar · Earthstar Geographics" />
      <TileLayer url={ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'} minZoom={8} maxZoom={18} />
      {voisins && <GeoJSON data={voisins} interactive={false} style={styleLeaflet} />}
      {onPick && <Clicks onPick={onPick} />}
      <Follow lat={position?.lat} lng={position?.lng} />
      {zone.length > 2 && <Polygon positions={inverser(zone)} interactive={false} pathOptions={{ color: '#3fae77', weight: 2.5, fillOpacity: 0.35 }} />}
      {position && (
        <CircleMarker center={[position.lat, position.lng]} radius={9} pathOptions={{ color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 }}>
          {label && <Tooltip>{label}</Tooltip>}
        </CircleMarker>
      )}
    </MapContainer>
  )
}
