import { useEffect, useRef, useState } from 'react'
import { ChevronsUpDown, ChevronUp, ChevronDown, Eye, Pencil, MoreHorizontal, Trash2, Loader2 } from 'lucide-react'
import { Badge } from '#shared/components/ui.jsx'
import { formatDate } from '../utils/format.js'
import { isDeletable, isEditable, statusLabel, STATUS_COLORS } from '../services/missionsService.js'

// Menu « … » d'une ligne (actions secondaires).
function RowMenu({ row, onView, onEdit, onDelete }) {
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
  const run = (fn) => () => {
    setOpen(false)
    fn(row)
  }
  return (
    <div className="mt-menu" ref={box}>
      <button type="button" className="mt-act" aria-label={`Plus d'actions pour ${row.reference}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <div role="menu">
          <button type="button" role="menuitem" onClick={run(onView)}>
            <Eye size={15} /> Détails
          </button>
          {onEdit && (
            <button type="button" role="menuitem" onClick={run(onEdit)}>
              <Pencil size={15} /> Modifier
            </button>
          )}
          {onDelete && (
            <button type="button" role="menuitem" className="is-danger" onClick={run(onDelete)}>
              <Trash2 size={15} /> Supprimer
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function SortHead({ col, sort, onSort }) {
  if (!col.sort) return <th className={col.className}>{col.label}</th>
  const on = sort.key === col.key
  const Icon = !on ? ChevronsUpDown : sort.dir === 'asc' ? ChevronUp : ChevronDown
  return (
    <th className={col.className} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="mt-sort" onClick={() => onSort(col.key)}>
        {col.label}
        <Icon size={13} aria-hidden="true" />
      </button>
    </th>
  )
}

const MISSION_COLUMNS = [
  { key: 'reference', label: 'Référence', sort: true, className: 'mt-ref' },
  { key: 'title', label: 'Mission & Intitulé', sort: true, className: 'mt-title' },
  { key: 'type', label: 'Type de mission', sort: true },
  { key: 'unit', label: 'Unité concernée & Lieu', sort: true, className: 'mt-unit' },
  { key: 'staff', label: 'Effectif', sort: true, className: 'mt-num' },
  { key: 'start_date', label: 'Dates', sort: true },
  { key: 'status', label: 'Statut', sort: true },
]

export default function MissionsTable({ rows, typeLabel, sort, onSort, onView, onEdit, onDelete, empty, busyId }) {
  // Ligne sélectionnée (surlignage) : clic ou Espace ; Entrée ouvre la fiche.
  const [selected, setSelected] = useState(null)
  const fromControl = (e) => e.target.closest('button, a, input, select')
  const onRowKey = (e, r) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter') onView(r)
    if (e.key === ' ') {
      e.preventDefault()
      setSelected((s) => (s === r.id ? null : r.id))
    }
  }
  return (
    <div className="mt-scroll">
      <table className="mt-table">
        <thead>
          <tr>
            {MISSION_COLUMNS.map((c) => (
              <SortHead key={c.key} col={c} sort={sort} onSort={onSort} />
            ))}
            <th className="mt-actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={MISSION_COLUMNS.length + 1} className="mt-empty">
                {empty}
              </td>
            </tr>
          )}
          {rows.map((r) => (
            <tr
              key={r.id}
              tabIndex={0}
              aria-selected={selected === r.id}
              aria-busy={busyId === r.id || undefined}
              className={busyId === r.id ? 'is-busy' : undefined}
              onClick={(e) => !fromControl(e) && setSelected((s) => (s === r.id ? null : r.id))}
              onKeyDown={(e) => onRowKey(e, r)}
            >
              <td className="mt-ref">{r.reference}</td>
              <td className="mt-title">
                <span title={r.title}>{r.title}</span>
              </td>
              <td>{typeLabel(r.type)}</td>
              <td className="mt-unit">
                <span title={r.unit}>{r.unit}</span>
                <small>{r.location}</small>
              </td>
              <td className="mt-num">{r.staff ?? '—'}</td>
              <td title={r.end_date !== r.start_date ? `${formatDate(r.start_date)} → ${formatDate(r.end_date)}` : undefined}>
                {formatDate(r.start_date)}
              </td>
              <td>
                <Badge value={r.status} label={statusLabel(r.status)} colors={STATUS_COLORS} />
              </td>
              <td className="mt-actions">
                <div>
                  <button type="button" className="mt-act" title="Détails" aria-label={`Détails de ${r.reference}`} onClick={() => onView(r)}>
                    <Eye size={16} />
                  </button>
                  <button
                    type="button"
                    className="mt-act"
                    title="Modifier"
                    aria-label={`Modifier ${r.reference}`}
                    disabled={!onEdit || !isEditable(r)}
                    onClick={() => onEdit?.(r)}
                  >
                    <Pencil size={15} />
                  </button>
                  {busyId === r.id ? (
                    <span className="mt-act mt-wait" role="status" aria-label="Suppression en cours">
                      <Loader2 size={16} className="mi-spin" />
                    </span>
                  ) : (
                    <RowMenu row={r} onView={onView} onEdit={isEditable(r) ? onEdit : undefined} onDelete={isDeletable(r) ? onDelete : undefined} />
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
