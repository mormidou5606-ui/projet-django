import { useEffect } from 'react'
import { AttributionControl, CircleMarker, GeoJSON, MapContainer, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import regions from '../assets/morocco_regions.json'

const ESRI = 'https://services.arcgisonline.com/ArcGIS/rest/services/'
const MOROCCO = [29.5, -8.5]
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

export default function LeafletPosition({ position, label, color = '#1f5a3d', onPick }) {
  return (
    <MapContainer
      center={position ? [position.lat, position.lng] : MOROCCO}
      zoom={position ? 12 : 5}
      attributionControl={false}
      scrollWheelZoom={Boolean(onPick)}
      style={{ height: 260, borderRadius: 10, border: '1px solid var(--border)', marginTop: 10, zIndex: 0, cursor: onPick ? 'crosshair' : undefined }}
    >
      {/* Comme la carte principale : fond satellite sans texte, limites des 12 régions, puis les noms à partir du zoom 8. */}
      <AttributionControl prefix={false} />
      <TileLayer url={ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}'} maxZoom={18} attribution="Esri · Maxar · Earthstar Geographics" />
      <TileLayer url={ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'} minZoom={8} maxZoom={18} />
      <GeoJSON data={regions} interactive={false} style={{ color: '#73f8c6', weight: 1.25, fill: false }} />
      {onPick && <Clicks onPick={onPick} />}
      <Follow lat={position?.lat} lng={position?.lng} />
      {position && (
        <CircleMarker center={[position.lat, position.lng]} radius={9} pathOptions={{ color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 }}>
          {label && <Tooltip>{label}</Tooltip>}
        </CircleMarker>
      )}
    </MapContainer>
  )
}
