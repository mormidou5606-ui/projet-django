import { useState } from 'react'
import { Truck, PackagePlus, PencilLine, Trash2, Loader2 } from 'lucide-react'
import { Badge, Modal, Spinner, inputStyle, btnPrimary, btnGhost } from '#shared/components/ui.jsx'
import { toast } from '#shared/utils/toastStore.js'
import {
  MATERIAL_CONDITIONS,
  listVehicles,
  loadAvailability,
  vehicleStatus,
  assignVehicles,
  removeVehicle,
  saveMaterial,
  removeMaterial,
} from '../services/missionsService.js'
import { Empty, ErrorState } from './common.jsx'
import { useResource } from '#shared/hooks/useResource.js'
import { btnDanger as danger } from '../utils/format.js'

const labelOf = (types, t) => types.find((v) => v.value === t)?.label || t
const STATUS_COLORS = { maintenance: '#d65353', a_verifier: '#c59a3d', bon: '#398466', hors_service: '#d65353' }

// Onglet Logistique : besoins prévus, véhicules et matériel affectés.
export default function LogistiqueTab({ mission: m, vehicleTypes, catalog, locked, onChange, w }) {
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

  const typeLabel = (t) => labelOf(vehicleTypes, t)
  const needs = vehicleTypes.filter((v) => Number(m.vehicles?.[v.value]) > 0)
  const cars = m.assigned_vehicles
  const statusLabel = {
    disponible: w('Disponible', 'متاح', 'Available'),
    en_mission: w('En mission', 'في مهمة', 'On mission'),
    maintenance: w('En maintenance', 'في الصيانة', 'Under maintenance'),
    hors_service: w('Hors service', 'خارج الخدمة', 'Out of service'),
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
                const s = vehicleStatus(v, m)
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
                          onClick={() => window.confirm(w(`Retirer le véhicule ${v.plate} ?`, `سحب المركبة ${v.plate}؟`, `Remove vehicle ${v.plate}?`)) && run(removeVehicle(m, v.id))}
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
          <button type="button" style={btnPrimary} disabled={catalog.every((c) => m.materials.some((x) => x.item_id === c.id))} onClick={() => open('material')}>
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
                const item = x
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
                          onClick={() => window.confirm(w(`Retirer « ${item.name} » ?`, `سحب « ${item.name} »؟`, `Remove "${item.name}"?`)) && run(removeMaterial(m, x.item_id))}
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
          vehicleTypes={vehicleTypes}
          w={w}
          error={error}
          statusLabel={statusLabel}
          onClose={() => setModal(null)}
          busy={busy}
          onSubmit={(ids) => run(assignVehicles(m, ids)).then((ok) => ok && setModal(null))}
        />
      )}
      {modal && modal !== 'vehicle' && (
        <MaterialModal
          mission={m}
          line={modal.line}
          catalog={catalog}
          w={w}
          error={error}
          condLabel={condLabel}
          onClose={() => setModal(null)}
          busy={busy}
          onSubmit={(line) => run(saveMaterial(m, line)).then((ok) => ok && setModal(null))}
        />
      )}
    </>
  )
}

const loadChoices = (id) => Promise.all([listVehicles(), loadAvailability(id)]).then(([fleet, { vehicles }]) => ({ fleet, availability: vehicles }))

function AssignVehicleModal({ mission, vehicleTypes, w, error, busy, statusLabel, onClose, onSubmit }) {
  const { data, error: loadError } = useResource(loadChoices, mission.id)
  const fleet = data?.fleet || []
  const units = [...new Set([mission.unit, ...fleet.map((v) => v.unit)])].sort((a, b) => a.localeCompare(b, 'fr'))
  const typeLabel = (t) => labelOf(vehicleTypes, t)
  const [unit, setUnit] = useState(mission.unit)
  const [type, setType] = useState('')
  const [picked, setPicked] = useState([])
  const list = fleet.filter((v) => (!unit || v.unit === unit) && (!type || v.type === type))
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  return (
    <Modal title={w('Affecter un véhicule', 'تخصيص مركبة', 'Assign a vehicle')} onClose={onClose} wide>
      <div className="missions-modal-body">
        <div className="missions-modal-tools">
          <select style={inputStyle} value={unit} onChange={(e) => setUnit(e.target.value)} aria-label={w('Unité', 'الوحدة', 'Unit')}>
            <option value="">{w('Toutes les unités', 'كل الوحدات', 'All units')}</option>
            {units.map((u) => <option key={u}>{u}</option>)}
          </select>
          <select style={inputStyle} value={type} onChange={(e) => setType(e.target.value)} aria-label={w('Type', 'النوع', 'Type')}>
            <option value="">{w('Tous les types', 'كل الأنواع', 'All types')}</option>
            {vehicleTypes.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
          </select>
        </div>
        <div className="missions-pick">
          {list.map((v) => {
            const s = data.availability[v.id] || { state: 'hors_service' }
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
                {statusLabel[s.state] && <em>{statusLabel[s.state]}</em>}
                {s.state === 'busy' && <em>{w('Indisponible', 'غير متاح', 'Unavailable')} {s.ref && ` · ${s.ref}`}</em>}
              </div>
            )
          })}
          {!data && !loadError && <Spinner />}
          {loadError && <ErrorState message={loadError} />}
          {data && !list.length && <p className="missions-empty-state">{w('Aucun véhicule trouvé.', 'لم يتم العثور على أي مركبة.', 'No vehicle found.')}</p>}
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

function MaterialModal({ mission, line, catalog, w, error, busy, condLabel, onClose, onSubmit }) {
  const taken = new Set(mission.materials.map((x) => x.item_id))
  const choices = line ? catalog.filter((c) => c.id === line.item_id) : catalog.filter((c) => !taken.has(c.id))
  const [form, setForm] = useState(line || { item_id: choices[0]?.id, planned: 1, assigned: 0, condition: 'bon' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const item = catalog.find((c) => c.id === Number(form.item_id)) || (line && { id: line.item_id, name: line.name, category: line.category })
  const { data, error: loadError } = useResource(loadAvailability, mission.id)
  const available = data?.materials[item?.id] ?? 0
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
          {item?.category} · {w('Disponible sur la période', 'المتاح خلال الفترة', 'Available for the period')} : <b>{data ? available : '…'}</b> / {item?.stock ?? '—'}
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
        {(error || loadError) && <p className="missions-error" role="alert">{error || loadError}</p>}
        <footer className="missions-actions missions-modal-foot">
          <button type="button" style={btnGhost} onClick={onClose}>{w('Annuler', 'إلغاء', 'Cancel')}</button>
          <span />
          <button type="submit" style={btnPrimary} disabled={!item || !data || busy} aria-busy={busy || undefined}>
            {busy && <Loader2 size={15} className="mi-spin" aria-hidden="true" />}
            <PackagePlus size={15} /> {w('Enregistrer', 'حفظ', 'Save')}
          </button>
        </footer>
      </form>
    </Modal>
  )
}
