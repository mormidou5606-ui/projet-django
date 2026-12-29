import { useState } from 'react'
import { UserPlus, Crown, PencilLine, UserMinus, Loader2 } from 'lucide-react'
import { Badge, Modal, Spinner, inputStyle, btnPrimary, btnGhost } from '#shared/components/ui.jsx'
import { toast } from '#shared/utils/toastStore.js'
import {
  CHIEF,
  agentName,
  listAgents,
  loadAvailability,
  assignPersonnel,
  updatePersonnel,
  setChief,
  removePersonnel,
} from '../services/missionsService.js'
import { Empty, ErrorState, Facts } from './common.jsx'
import { useResource } from '#shared/hooks/useResource.js'
import { btnDanger } from '../utils/format.js'

const norm = (s) => String(s).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

// Onglet Personnel : effectifs, tableau des affectations, modales d'affectation.
export default function PersonnelTab({ mission: m, functions, locked, onChange, w }) {
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  // Opération asynchrone : état « en cours » pour les boutons, toast en cas de succès.
  const [busy, setBusy] = useState(false)
  const run = (p) => {
    setBusy(true)
    return p
      .then(
        (next) => {
          setError('')
          onChange(next)
          toast('Modification enregistrée.')
          return true
        },
        (e) => (setError(e.message), false),
      )
      .finally(() => setBusy(false))
  }

  const rows = m.personnel
  const chief = rows.find((a) => a.id === m.chief_id)
  const remaining = m.staff ? m.staff - rows.length : Infinity // sans effectif prévu, aucun plafond

  return (
    <>
      <Facts
        items={[
          [w('Chef de mission', 'رئيس المهمة', 'Mission leader'), chief ? agentName(chief) : `${m.chief || '—'} ${w('(non affecté)', '(غير معين)', '(not assigned)')}`],
          [w('Effectif prévu', 'العدد المتوقع', 'Planned staff'), m.staff],
          [w('Effectif affecté', 'العدد المعين', 'Assigned staff'), m.staff ? `${rows.length} / ${m.staff}` : String(rows.length)],
        ]}
      />
      <div className="missions-section-head">
        <h3>{w('Personnel affecté', 'الأفراد المعينون', 'Assigned staff')}</h3>
        {!locked && (
          <button type="button" style={btnPrimary} disabled={remaining <= 0} title={remaining <= 0 ? w('Effectif prévu atteint', 'تم بلوغ العدد المتوقع', 'Planned staff reached') : undefined} onClick={() => (setError(''), setAdding(true))}>
            <UserPlus size={15} /> {w('Affecter du personnel', 'تعيين أفراد', 'Assign staff')}
          </button>
        )}
      </div>
      {error && !adding && !editing && <p className="missions-error" role="alert">{error}</p>}
      {rows.length ? (
        <div className="missions-table">
          <table>
            <thead>
              <tr>
                <th>{w('Matricule', 'الرقم', 'Service no.')}</th>
                <th>{w('Grade', 'الرتبة', 'Rank')}</th>
                <th>{w('Nom', 'الاسم العائلي', 'Last name')}</th>
                <th>{w('Prénom', 'الاسم الشخصي', 'First name')}</th>
                <th>{w('Unité', 'الوحدة', 'Unit')}</th>
                <th>{w('Fonction', 'المهمة', 'Role')}</th>
                {!locked && <th>{w('Actions', 'إجراءات', 'Actions')}</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>{a.matricule}</td>
                  <td>{a.grade}</td>
                  <td>{a.last_name}</td>
                  <td>{a.first_name}</td>
                  <td>{a.unit}</td>
                  <td>
                    {a.id === m.chief_id ? <Badge value="chef" label={w('Chef de mission', 'رئيس المهمة', 'Mission leader')} colors={{ chef: '#c59a3d' }} /> : a.role}
                  </td>
                  {!locked && (
                    <td className="missions-row-actions">
                      {a.id !== m.chief_id && (
                        <button type="button" style={btnGhost} onClick={() => run(setChief(m, a.id))} aria-label={w('Désigner chef de mission', 'تعيين رئيس المهمة', 'Make mission leader') + ' — ' + agentName(a)}>
                          <Crown size={13} /> {w('Chef', 'رئيس', 'Leader')}
                        </button>
                      )}
                      <button type="button" style={btnGhost} onClick={() => (setError(''), setEditing(a))} aria-label={w('Modifier', 'تعديل', 'Edit') + ' — ' + agentName(a)}>
                        <PencilLine size={13} />
                      </button>
                      <button
                        type="button"
                        style={btnDanger}
                        aria-label={w('Retirer', 'سحب', 'Remove') + ' — ' + agentName(a)}
                        onClick={() => window.confirm(w(`Retirer ${agentName(a)} de la mission ?`, `سحب ${agentName(a)} من المهمة؟`, `Remove ${agentName(a)}?`)) && run(removePersonnel(m, a.id))}
                      >
                        <UserMinus size={13} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>{w('Aucun personnel affecté.', 'لا يوجد أفراد معينون.', 'No staff assigned.')}</Empty>
      )}

      {adding && (
        <AssignPersonnelModal
          mission={m}
          functions={functions}
          remaining={remaining}
          w={w}
          error={error}
          onClose={() => setAdding(false)}
          busy={busy}
          onSubmit={(entries) => run(assignPersonnel(m, entries)).then((ok) => ok && setAdding(false))}
        />
      )}
      {editing && (
        <Modal title={w('Modifier l’affectation', 'تعديل التعيين', 'Edit assignment') + ' — ' + agentName(editing)} onClose={() => setEditing(null)}>
          <EditRole
            agent={editing}
            functions={functions}
            busy={busy}
            w={w}
            error={error}
            onCancel={() => setEditing(null)}
            onSave={(role) =>
              run(updatePersonnel(m, editing.id, role)).then((ok) => ok && setEditing(null))
            }
          />
        </Modal>
      )}
    </>
  )
}

function EditRole({ agent, functions, busy, w, error, onCancel, onSave }) {
  const [role, setRole] = useState(agent.role)
  return (
    <div className="missions-modal-body">
      <p className="missions-hint">
        {agent.matricule} · {agent.unit}
      </p>
      <label className="missions-modal-field">
        {w('Fonction', 'المهمة', 'Role')}
        <select style={{ ...inputStyle, width: '100%' }} value={role} onChange={(e) => setRole(e.target.value)}>
          {functions.map((f) => <option key={f}>{f}</option>)}
        </select>
      </label>
      {error && <p className="missions-error" role="alert">{error}</p>}
      <footer className="missions-actions missions-modal-foot">
        <button type="button" style={btnGhost} onClick={onCancel}>{w('Annuler', 'إلغاء', 'Cancel')}</button>
        <span />
        <button type="button" style={btnPrimary} disabled={busy} aria-busy={busy || undefined} onClick={() => onSave(role)}>{w('Enregistrer', 'حفظ', 'Save')}</button>
      </footer>
    </div>
  )
}

const loadChoices = (id) => Promise.all([listAgents(), loadAvailability(id)]).then(([agents, { personnel }]) => ({ agents, availability: personnel }))

function AssignPersonnelModal({ mission, functions, remaining, w, error, busy, onClose, onSubmit }) {
  const { data, error: loadError } = useResource(loadChoices, mission.id)
  const agents = data?.agents || []
  const units = [...new Set([mission.unit, ...agents.map((a) => a.unit)])].sort((a, b) => a.localeCompare(b, 'fr'))
  const [q, setQ] = useState('')
  const [unit, setUnit] = useState(mission.unit)
  const [picked, setPicked] = useState({})
  const list = agents.filter(
    (a) => (!unit || a.unit === unit) && (!q || norm(`${a.matricule} ${a.first_name} ${a.last_name} ${a.grade}`).includes(norm(q))),
  )
  const chosen = Object.entries(picked)
  const toggle = (a) =>
    setPicked(({ [a.id]: had, ...rest }) => (had ? rest : chosen.length >= remaining ? { ...rest } : { ...rest, [a.id]: 'Agent' }))
  const state = (a) => data.availability[a.id] || { state: 'inactive' }
  return (
    <Modal title={w('Affecter du personnel', 'تعيين أفراد', 'Assign staff')} onClose={onClose} wide>
      <div className="missions-modal-body">
        <div className="missions-modal-tools">
          <input type="search" style={inputStyle} value={q} onChange={(e) => setQ(e.target.value)} placeholder={w('Matricule, nom ou grade…', 'الرقم أو الاسم أو الرتبة…', 'Service no., name or rank…')} aria-label={w('Rechercher', 'بحث', 'Search')} />
          <select style={inputStyle} value={unit} onChange={(e) => setUnit(e.target.value)} aria-label={w('Unité', 'الوحدة', 'Unit')}>
            <option value="">{w('Toutes les unités', 'كل الوحدات', 'All units')}</option>
            {units.map((u) => <option key={u}>{u}</option>)}
          </select>
        </div>
        <p className="missions-hint">
          {w('Sélection', 'المختار', 'Selected')} : {chosen.length} · {w('places restantes', 'المقاعد المتبقية', 'remaining')} : {remaining - chosen.length}
        </p>
        <div className="missions-pick">
          {list.map((a) => {
            const s = state(a)
            const off = s.state !== 'free'
            return (
              <div key={a.id} className="missions-pick-row" data-off={off || undefined} data-on={picked[a.id] ? true : undefined}>
                <label>
                  <input type="checkbox" disabled={off || (!picked[a.id] && chosen.length >= remaining)} checked={!!picked[a.id]} onChange={() => toggle(a)} />
                  <span>
                    <b><bdi>{a.grade}</bdi> {a.first_name} {a.last_name}</b>
                    <small>{a.matricule} · {a.unit}</small>
                  </span>
                </label>
                {s.state === 'assigned' && <em>{w('Déjà affecté', 'معين مسبقا', 'Already assigned')}</em>}
                {s.state === 'busy' && <em>{w('Indisponible', 'غير متاح', 'Unavailable')} {s.ref && ` · ${s.ref}`}</em>}
                {s.state === 'inactive' && <em>{w('Pas en activité', 'ليس في الخدمة', 'Not on active duty')}</em>}
                {picked[a.id] && (
                  <select
                    style={inputStyle}
                    value={picked[a.id]}
                    aria-label={w('Fonction', 'المهمة', 'Role') + ' — ' + agentName(a)}
                    onChange={(e) => setPicked((p) => ({ ...p, [a.id]: e.target.value }))}
                  >
                    {functions.filter((f) => f !== CHIEF).map((f) => <option key={f}>{f}</option>)}
                  </select>
                )}
              </div>
            )
          })}
          {!data && !loadError && <Spinner />}
          {loadError && <ErrorState message={loadError} />}
          {data && !list.length && <p className="missions-empty-state">{w('Aucun agent trouvé.', 'لم يتم العثور على أي عون.', 'No staff found.')}</p>}
        </div>
        {error && <p className="missions-error" role="alert">{error}</p>}
        <footer className="missions-actions missions-modal-foot">
          <button type="button" style={btnGhost} onClick={onClose}>{w('Annuler', 'إلغاء', 'Cancel')}</button>
          <span />
          <button type="button" style={btnPrimary} disabled={!chosen.length || busy} aria-busy={busy || undefined} onClick={() => onSubmit(chosen.map(([agent_id, role]) => ({ agent_id, role })))}>
            {busy && <Loader2 size={15} className="mi-spin" aria-hidden="true" />}
            <UserPlus size={15} /> {w('Affecter', 'تعيين', 'Assign')} ({chosen.length})
          </button>
        </footer>
      </div>
    </Modal>
  )
}
