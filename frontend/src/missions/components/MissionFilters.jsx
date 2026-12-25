import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Filter, FilterX } from 'lucide-react'
import { MISSION_TYPES, MISSION_UNITS } from '../services/missionsService'
import { formatDate } from '../utils'

const GROUP_TABS = [
  ['', 'Toutes', 'total'],
  ['preparation', 'En préparation', 'preparation'],
  ['a_valider', 'À valider', 'a_valider'],
  ['en_cours', 'En cours', 'en_cours'],
  ['terminee', 'Terminées', 'terminee'],
]

// Liste native invisible posée sur un libellé compact (« Type : Tous ») : la largeur suit la valeur choisie.
function Select({ label, value, text, onChange, children }) {
  return (
    <label className={'mf-select mf-overlay' + (value ? ' is-set' : '')}>
      <span>{label} :</span>
      <b title={text}>{text}</b>
      <select value={value} onChange={onChange} aria-label={label}>
        {children}
      </select>
      <ChevronDown size={15} aria-hidden="true" />
    </label>
  )
}

// Choix de la période (du / au) dans une fenêtre déroulante.
function Period({ from, to, onChange }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => !box.current?.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  const text = from || to ? `${from ? formatDate(from) : '…'} – ${to ? formatDate(to) : '…'}` : 'Du / Au'
  return (
    <div className="mf-period" ref={box}>
      <button type="button" className={'mf-select' + (from || to ? ' is-set' : '')} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Période :</span> {text}
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="mf-pop" role="group" aria-label="Période">
          <label>
            Du
            <input type="date" value={from} max={to || undefined} onChange={(e) => onChange({ from: e.target.value, to })} />
          </label>
          <label>
            Au
            <input type="date" value={to} min={from || undefined} onChange={(e) => onChange({ from, to: e.target.value })} />
          </label>
          <button type="button" className="mf-link" onClick={() => onChange({ from: '', to: '' })} disabled={!from && !to}>
            Effacer la période
          </button>
        </div>
      )}
    </div>
  )
}

// Onglets par phase + filtres rapides (type, unité, période).
export default function MissionFilters({ value, onChange, onReset, group, onGroup, counts, active }) {
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value })
  return (
    <div className="mf-bar">
      <div className="mf-tabs" role="tablist" aria-label="Phase des missions">
        {GROUP_TABS.map(([key, label, stat]) => (
          <button key={key || 'all'} type="button" role="tab" aria-selected={group === key} onClick={() => onGroup(key)}>
            {label} ({counts[stat]})
          </button>
        ))}
      </div>
      <div className="mf-quick">
        <Select label="Type" value={value.type} text={MISSION_TYPES.find((o) => o.value === value.type)?.short || 'Tous'} onChange={set('type')}>
          <option value="">Tous</option>
          {MISSION_TYPES.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
        <Select label="Unité" value={value.unit} text={value.unit || 'Tous'} onChange={set('unit')}>
          <option value="">Tous</option>
          {MISSION_UNITS.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </Select>
        <Period from={value.from} to={value.to} onChange={(p) => onChange({ ...value, ...p })} />
        <button
          type="button"
          className="mf-icon"
          onClick={onReset}
          disabled={!active}
          title="Réinitialiser les filtres"
          aria-label="Réinitialiser les filtres"
        >
          {active ? <FilterX size={16} /> : <Filter size={16} />}
        </button>
      </div>
    </div>
  )
}
