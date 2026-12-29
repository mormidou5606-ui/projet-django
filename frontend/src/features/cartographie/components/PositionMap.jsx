import { lazy, Suspense } from 'react'
import { Spinner } from '#shared/components/ui.jsx'

// Leaflet n'est chargé que si une petite carte est affichée.
const LeafletPosition = lazy(() => import('./LeafletPosition.jsx'))
const PositionMap3D = lazy(() => import('./PositionMap3D.jsx'))

// Carte d'une position { lat, lng }. Avec `onPick`, un clic choisit la position.
// Avec `elements`, la carte est en 3D et montre les éléments de la mission (world/elements).
// `palette` : grades et types de véhicule proposés en saisie, tels que lus par loadReferentials.
export default function PositionMap(props) {
  const Carte = props.elements ? PositionMap3D : LeafletPosition
  // La place de la carte est réservée pendant son chargement, pour ne pas déplacer les boutons dessous.
  const attente = (
    <div style={{ height: props.elements ? 'calc(clamp(480px, 78vh, 900px) + 10px)' : 270, overflow: 'hidden' }}>
      <Spinner />
    </div>
  )
  return (
    <Suspense fallback={attente}>
      <Carte {...props} />
    </Suspense>
  )
}
