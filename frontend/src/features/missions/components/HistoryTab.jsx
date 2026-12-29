import { useState } from 'react'
import { PlusCircle, PencilLine, RefreshCw, ShieldCheck, Users, UserMinus, XCircle, FileText, History, Paperclip } from 'lucide-react'
import { Empty } from './common.jsx'
import { formatDateTime as when } from '../utils/format.js'

// Étape 6 : historique chronologique, filtrable par nature d'action.
const KINDS = {
  creation: ['Création', PlusCircle],
  modification: ['Modification', PencilLine],
  affectation: ['Affectation', Users],
  retrait: ['Retrait', UserMinus],
  statut: ['Changement de statut', RefreshCw],
  validation: ['Validation', ShieldCheck],
  refus: ['Refus', XCircle],
  compte_rendu: ['Compte rendu', FileText],
  document: ['Document', Paperclip],
  urgence: ['Urgence', ShieldCheck],
}
const FILTERS = [
  ['', 'Tout'],
  ['creation modification document', 'Création et modifications'],
  ['affectation retrait', 'Affectations et retraits'],
  ['statut', 'Statuts'],
  ['validation refus compte_rendu urgence', 'Validations et comptes rendus'],
]

export default function HistoryTab({ history }) {
  const [filter, setFilter] = useState('')
  const rows = [...history]
    .map((h, i) => ({ ...h, i }))
    .sort((a, b) => a.at.localeCompare(b.at) || a.i - b.i)
    .filter((h) => !filter || filter.split(' ').includes(h.kind))
  return (
    <>
      <div className="missions-history-filter" role="group" aria-label="Filtrer l’historique">
        {FILTERS.map(([value, label]) => (
          <button key={label} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
            {label}
          </button>
        ))}
      </div>
      {rows.length ? (
        <ol className="missions-history">
          {rows.map((h) => {
            const [label, Icon] = KINDS[h.kind] || [h.kind, History]
            return (
              <li key={h.i} data-kind={h.kind}>
                <Icon size={16} />
                <div>
                  <b>{label}</b>
                  <span>{h.detail}</span>
                  <small>
                    {when(h.at)} · <strong>{h.by}</strong>
                  </small>
                </div>
              </li>
            )
          })}
        </ol>
      ) : (
        <Empty>Aucune entrée pour ce filtre.</Empty>
      )}
    </>
  )
}
