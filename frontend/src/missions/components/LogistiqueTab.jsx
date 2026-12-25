import { useMemo, useState } from 'react'
import { Truck, PackagePlus, PencilLine, Trash2, Loader2 } from 'lucide-react'
import { Badge, Modal, inputStyle, btnPrimary, btnGhost } from '../../components/ui'
import { toast } from '../../components/toastStore'
import {
  FLEET,
  CATALOG,
  VEHICLE_TYPES,
  MISSION_UNITS,
  MATERIAL_CONDITIONS,
  vehicleAvailability,
  vehicleStatus,
  materialAvailable,
  assignVehicles,
  removeVehicle,
  saveMaterial,
  removeMaterial,
} from '../services/missionsService'
import { Empty } from './common'
import { btnDanger as danger } from '../utils'

const typeLabel = (t) => VEHICLE_TYPES.find((v) => v.value === t)?.label || t
const STATUS_COLORS = { maintenance: '#d65353', a_verifier: '#c59a3d', bon: '#398466', hors_service: '#d65353' }

// Onglet Logistique : besoins prévus, véhicules et matériel affectés.
export default function LogistiqueTab({ mission: m, locked, onChange, by, w }) {
  const [modal, setModal] = useState(null) // 'vehicle' | {item} | 'material'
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
  const open = (v) => (setError(''), setModal(v))

  const needs = VEHICLE_TYPES.filter((v) => Number(m.vehicles?.[v.value]) > 0)
  const cars = m.vehicle_ids.map((id) => FLEET[id - 1])
  const statusLabel = {
    disponible: w('Disponible', 'متاح', 'Available'),
    en_mission: w('En mission', 'في مهمة', 'On mission'),
    maintenance: w('En maintenance', 'في الصيانة', 'Under maintenance'),
  }
  const condLabel = (c) => ({ bon: w('Bon état', 'حالة جيدة', 'Good'), a_verifier: w('À vérifier', 'للتحقق', 'To check'), hors_service: w('Hors service', 'معطل', 'Out of service') })[c]

  return (
    <>
      {needs.length > 0 && (
        <>
          <h3>{w('Besoins prévus', 'الحاجيات المتوقعة', 'Planned needs')}</h3>
          <ul className="missions-chips">
            {needs.map((v) => {
              const got = cars.filter((c) => c.type === v.value).length
              return (
                <li key={v.value} data-met={got >= Number(m.vehicles[v.value]) || undefined}>
                  {v.label} : {got} / {m.vehicles[v.value]}
                </li>
              )
            })}
          </ul>
        </>
      )}

      <div className="missions-section-head">
        <h3>
          {w('Véhicules affectés', 'المركبات المخصصة', 'Assigned vehicles')} ({cars.length})
        </h3>
        {!locked && (
          <button type="button" style={btnPrimary} onClick={() => open('vehicle')}>
            <Truck size={15} /> {w('Affecter un véhicule', 'تخصيص مركبة', 'Assign a vehicle')}
          </button>
        )}
      </div>
      {error && !modal && <p className="missions-error" role="alert">{error}</p>}
      {cars.length ? (
        <div className="missions-table">
          <table>
            <thead>
              <tr>
                <th>{w('Immatriculation', 'الترقيم', 'Plate')}</th>
                <th>{w('Type', 'النوع', 'Type')}</th>
                <th>{w('Marque', 'العلامة', 'Make')}</th>
                <th>{w('Chauffeur', 'السائق', 'Driver')}</th>
                <th>{w('Statut', 'الحالة', 'Status')}</th>
                {!locked && <th>{w('Actions', 'إجراءات', 'Actions')}</th>}
              </tr>
            </thead>
            <tbody>
              {cars.map((v) => {
                const s = vehicleStatus(v)
                return (
                  <tr key={v.id}>
                    <td className="missions-mono">{v.plate}</td>
                    <td>{typeLabel(v.type)}</td>
                    <td>{v.brand}</td>
                    <td>{v.driver}</td>
                    <td>
                      <Badge value={s} label={statusLabel[s]} colors={STATUS_COLORS} />
                    </td>
                    {!locked && (
                      <td className="missions-row-actions">
                        <button
                          type="button"
                          style={danger}
                          aria-label={w('Retirer', 'سحب', 'Remove') + ' — ' + v.plate}
                          onClick={() => window.confirm(w(`Retirer le véhicule ${v.plate} ?`, `سحب المركبة ${v.plate}؟`, `Remove vehicle ${v.plate}?`)) && run(removeVehicle(m.id, v.id, by))}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>{w('Aucun véhicule affecté.', 'لا توجد مركبات مخصصة.', 'No vehicle assigned.')}</Empty>
      )}

      <div className="missions-section-head">
        <h3>
          {w('Matériel affecté', 'العتاد المخصص', 'Assigned equipment')} ({m.materials.length})
        </h3>
        {!locked && (
          <button type="button" style={btnPrimary} disabled={m.materials.length >= CATALOG.length} onClick={() => open('material')}>
            <PackagePlus size={15} /> {w('Affecter du matériel', 'تخصيص عتاد', 'Assign equipment')}
          </button>
        )}
      </div>
      {m.materials.length ? (
        <div className="missions-table">
          <table>
            <thead>
              <tr>
                <th>{w('Désignation', 'التسمية', 'Item')}</th>
                <th>{w('Catégorie', 'الفئة', 'Category')}</th>
                <th>{w('Qté prévue', 'الكمية المتوقعة', 'Planned qty')}</th>
                <th>{w('Qté affectée', 'الكمية المخصصة', 'Assigned qty')}</th>
                <th>{w('État', 'الحالة', 'Condition')}</th>
                {!locked && <th>{w('Actions', 'إجراءات', 'Actions')}</th>}
              </tr>
            </thead>
            <tbody>
              {m.materials.map((x) => {
                const item = CATALOG[x.item_id - 1]
                return (
                  <tr key={x.item_id}>
                    <td>{item.name}</td>
                    <td>{item.category}</td>
                    <td className="missions-num">{x.planned}</td>
                    <td className="missions-num" data-short={x.assigned < x.planned || undefined}>{x.assigned}</td>
                    <td>
                      <Badge value={x.condition} label={condLabel(x.condition)} colors={STATUS_COLORS} />
                    </td>
                    {!locked && (
                      <td className="missions-row-actions">
                        <button type="button" style={btnGhost} aria-label={w('Modifier', 'تعديل', 'Edit') + ' — ' + item.name} onClick={() => open({ line: x })}>
                          <PencilLine size={13} />
                        </button>
                        <button
                          type="button"
                          style={danger}
                          aria-label={w('Retirer', 'سحب', 'Remove') + ' — ' + item.name}
                          onClick={() => window.confirm(w(`Retirer « ${item.name} » ?`, `سحب « ${item.name} »؟`, `Remove "${item.name}"?`)) && run(removeMaterial(m.id, x.item_id, by))}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>{w('Aucun matériel affecté.', 'لا يوجد عتاد مخصص.', 'No equipment assigned.')}</Empty>
      )}
      {m.equipment_other && (
        <p className="missions-hint">
          {w('Autres besoins signalés', 'حاجيات أخرى', 'Other needs')} : {m.equipment_other}
        </p>
      )}

      {modal === 'vehicle' && (
        <AssignVehicleModal
          mission={m}
          w={w}
          error={error}
          statusLabel={statusLabel}
          onClose={() => setModal(null)}
          busy={busy}
          onSubmit={(ids) => run(assignVehicles(m.id, ids, by)).then((ok) => ok && setModal(null))}
        />
      )}
      {modal && modal !== 'vehicle' && (
        <MaterialModal
          mission={m}
          line={modal.line}
          w={w}
          error={error}
          condLabel={condLabel}
          onClose={() => setModal(null)}
          busy={busy}
          onSubmit={(line) => run(saveMaterial(m.id, line, by)).then((ok) => ok && setModal(null))}
        />
      )}
    </>
  )
}

function AssignVehicleModal({ mission, w, error, busy, statusLabel, onClose, onSubmit }) {
  const availability = useMemo(() => vehicleAvailability(mission.id), [mission])
  const [unit, setUnit] = useState(mission.unit)
  const [type, setType] = useState('')
  const [picked, setPicked] = useState([])
  const list = FLEET.filter((v) => (!unit || v.unit === unit) && (!type || v.type === type))
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  return (
    <Modal title={w('Affecter un véhicule', 'تخصيص مركبة', 'Assign a vehicle')} onClose={onClose} wide>
      <div className="missions-modal-body">
        <div className="missions-modal-tools">
          <select style={inputStyle} value={unit} onChange={(e) => setUnit(e.target.value)} aria-label={w('Unité', 'الوحدة', 'Unit')}>
            <option value="">{w('Toutes les unités', 'كل الوحدات', 'All units')}</option>
            {MISSION_UNITS.map((u) => <option key={u}>{u}</option>)}
          </select>
          <select style={inputStyle} value={type} onChange={(e) => setType(e.target.value)} aria-label={w('Type', 'النوع', 'Type')}>
            <option value="">{w('Tous les types', 'كل الأنواع', 'All types')}</option>
            {VEHICLE_TYPES.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
          </select>
        </div>
        <div className="missions-pick">
          {list.map((v) => {
            const s = availability[v.id]
            const off = s.state !== 'free'
            return (
              <div key={v.id} className="missions-pick-row" data-off={off || undefined} data-on={picked.includes(v.id) || undefined}>
                <label>
                  <input type="checkbox" disabled={off} checked={picked.includes(v.id)} onChange={() => toggle(v.id)} />
                  <span>
                    <b>
                      <span className="missions-mono">{v.plate}</span> · {typeLabel(v.type)}
                    </b>
                    <small>
                      {v.brand} · {v.driver} · {v.unit}
                    </small>
                  </span>
                </label>
                {s.state === 'assigned' && <em>{w('Déjà affecté', 'مخصص مسبقا', 'Already assigned')}</em>}
                {s.state === 'maintenance' && <em>{statusLabel.maintenance}</em>}
                {s.state === 'busy' && <em>{w('Indisponible', 'غير متاح', 'Unavailable')} · {s.ref}</em>}
              </div>
            )
          })}
          {!list.length && <p className="missions-empty-state">{w('Aucun véhicule trouvé.', 'لم يتم العثور على أي مركبة.', 'No vehicle found.')}</p>}
        </div>
        {error && <p className="missions-error" role="alert">{error}</p>}
        <footer className="missions-actions missions-modal-foot">
          <button type="button" style={btnGhost} onClick={onClose}>{w('Annuler', 'إلغاء', 'Cancel')}</button>
          <span />
          <button type="button" style={btnPrimary} disabled={!picked.length || busy} aria-busy={busy || undefined} onClick={() => onSubmit(picked)}>
            {busy ? <Loader2 size={15} className="mi-spin" aria-hidden="true" /> : <Truck size={15} />} {w('Affecter', 'تخصيص', 'Assign')} ({picked.length})
          </button>
        </footer>
      </div>
    </Modal>
  )
}

function MaterialModal({ mission, line, w, error, busy, condLabel, onClose, onSubmit }) {
  const taken = new Set(mission.materials.map((x) => x.item_id))
  const choices = line ? CATALOG.filter((c) => c.id === line.item_id) : CATALOG.filter((c) => !taken.has(c.id))
  const [form, setForm] = useState(line || { item_id: choices[0]?.id, planned: 1, assigned: 0, condition: 'bon' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const item = CATALOG.find((c) => c.id === Number(form.item_id))
  const available = item ? materialAvailable(mission.id, item.id) : 0
  const field = { ...inputStyle, width: '100%' }
  return (
    <Modal
      title={line ? w('Modifier le matériel', 'تعديل العتاد', 'Edit equipment') + ' — ' + item.name : w('Affecter du matériel', 'تخصيص عتاد', 'Assign equipment')}
      onClose={onClose}
    >
      <form
        className="missions-modal-body"
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit(form)
        }}
      >
        {!line && (
          <label className="missions-modal-field">
            {w('Désignation', 'التسمية', 'Item')}
            <select style={field} value={form.item_id} onChange={set('item_id')}>
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {c.category}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className="missions-hint">
          {item?.category} · {w('Disponible sur la période', 'المتاح خلال الفترة', 'Available for the period')} : <b>{available}</b> / {item?.stock}
        </p>
        <div className="missions-modal-grid">
          <label className="missions-modal-field">
            {w('Quantité prévue', 'الكمية المتوقعة', 'Planned quantity')}
            <input style={field} type="number" min="1" max="9999" step="1" required value={form.planned} onChange={set('planned')} />
          </label>
          <label className="missions-modal-field">
            {w('Quantité affectée', 'الكمية المخصصة', 'Assigned quantity')}
            <input style={field} type="number" min="0" max={Math.min(Number(form.planned) || 0, available)} step="1" required value={form.assigned} onChange={set('assigned')} />
          </label>
          <label className="missions-modal-field">
            {w('État', 'الحالة', 'Condition')}
            <select style={field} value={form.condition} onChange={set('condition')}>
              {MATERIAL_CONDITIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {condLabel(c.value)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {error && <p className="missions-error" role="alert">{error}</p>}
        <footer className="missions-actions missions-modal-foot">
          <button type="button" style={btnGhost} onClick={onClose}>{w('Annuler', 'إلغاء', 'Cancel')}</button>
          <span />
          <button type="submit" style={btnPrimary} disabled={!item || busy} aria-busy={busy || undefined}>
            {busy && <Loader2 size={15} className="mi-spin" aria-hidden="true" />}
            <PackagePlus size={15} /> {w('Enregistrer', 'حفظ', 'Save')}
          </button>
        </footer>
      </form>
    </Modal>
  )
}
