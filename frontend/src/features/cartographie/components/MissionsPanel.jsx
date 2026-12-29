import { ChevronRight, MapPin, Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { StatusBadge } from './UniteCard.jsx'

const shortTitle = (t) => t.split(' — ')[0]

// Panneau de suivi : recherche, compteurs, liste des missions et calques opérationnels.
export default function MissionsPanel({ total, listed, stats, error, teamsError, term, setTerm, focus, onSelect, visible, onToggle, listRef }) {
  const navigate = useNavigate()
  return (
    <aside className="gm-side" aria-label="Suivi cartographique">
      <header>
        <h2>Suivi Cartographique</h2>
        <p>
          Missions ({total}), dont {stats.missions} en cours
        </p>
      </header>
      <label className="gm-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Rechercher une mission, unité..." aria-label="Rechercher une mission ou une unité" />
      </label>
      <dl className="gm-stats">
        <div>
          <dt>Missions Actives</dt>
          <dd>{stats.missions}</dd>
        </div>
        <div>
          <dt>Unités déployées</dt>
          <dd>{stats.units}</dd>
        </div>
        <div>
          <dt title="Agents affectés aux missions en cours ou suspendues">Effectifs</dt>
          <dd>{stats.staff}</dd>
        </div>
      </dl>
      <ul className="gm-list" ref={listRef} aria-label="Missions">
        {teamsError && <li className="gm-empty">Position des unités indisponible : {teamsError}</li>}
        {listed.length === 0 && <li className="gm-empty">{error || 'Aucune mission ne correspond.'}</li>}
        {listed.map((m) => (
          <li key={m.id} data-id={m.id}>
            <button type="button" className={'gm-card' + (focus === m.id ? ' is-active' : '')} aria-pressed={focus === m.id} onClick={() => onSelect(m)}>
              <b>
                {m.reference} • {shortTitle(m.title)}
              </b>
              <span className="gm-loc">
                <MapPin size={13} aria-hidden="true" />
                {m.location}
              </span>
              <span className="gm-row">
                <StatusBadge status={m.status} />
                {m.assigned > 0 && <small>{m.assigned} agent{m.assigned > 1 ? 's' : ''}</small>}
              </span>
            </button>
            {focus === m.id && (
              <button type="button" className="gm-open" onClick={() => navigate(`/missions/${m.id}`)}>
                Voir la fiche <ChevronRight size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <fieldset className="gm-layers">
        <legend className="sr-only">Affichage sur la carte</legend>
        {[
          ['missions', 'Missions'],
          ['zones', 'Zones des missions'],
          ['poi', "Points d'intérêt (POI)"],
          ['fa', 'Sites des Forces Auxiliaires'],
          ['elements', 'Éléments 3D'],
        ].map(([k, label]) => (
          <label key={k}>
            <input type="checkbox" checked={visible[k]} onChange={() => onToggle(k)} />
            {label}
          </label>
        ))}
      </fieldset>
    </aside>
  )
}
