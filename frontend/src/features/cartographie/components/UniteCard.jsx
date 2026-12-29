import { CircleDot, MapPin } from 'lucide-react'
import { STATUS_COLORS, statusLabel } from '#features/missions/services/missionsService.js'

export function StatusBadge({ status }) {
  return (
    <em className="gm-badge" style={{ '--statut': STATUS_COLORS[status] }}>
      <CircleDot size={11} aria-hidden="true" />
      {statusLabel(status)}
    </em>
  )
}

// Contenu de la popup : l'unité, la mission choisie et son statut, puis ses autres missions.
export default function UniteCard({ unite, mission, onSelect, onLocate }) {
  const autres = unite.missions.filter((m) => m.id !== mission.id)
  return (
    <article className="fa-card gm-unite">
      <h3>{unite.name}</h3>
      <p>
        <b>{mission.reference}</b> {mission.title}
      </p>
      <StatusBadge status={mission.status} />
      {autres.length > 0 && (
        <ul aria-label="Autres missions de l'unité">
          {autres.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => onSelect(m)}>
                {m.reference} <StatusBadge status={m.status} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {onLocate && (
        <div className="fa-card-actions">
          <button type="button" onClick={onLocate}>
            <MapPin size={13} aria-hidden="true" /> Voir le lieu de mission
          </button>
        </div>
      )}
    </article>
  )
}
