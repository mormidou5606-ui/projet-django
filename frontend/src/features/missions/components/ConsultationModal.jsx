import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Modal, inputStyle, btnPrimary, btnGhost } from '#shared/components/ui.jsx'
import { toast } from '#shared/utils/toastStore.js'
import { CONTACT_MEANS, recordConsultation } from '../services/missionsService.js'
import { nowStamp } from '../utils/format.js'

// Consultation immédiate du ministre, exigée pour une urgence (art. 21 al. 2).
export default function ConsultationModal({ mission, onSaved, onClose }) {
  const [form, setForm] = useState({ consulte_le: nowStamp(), moyen: 'telephone', interlocuteur: '', observations: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const field = { ...inputStyle, width: '100%' }
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const saved = await recordConsultation(mission.id, form)
      toast('Consultation enregistrée.')
      onSaved(saved)
      onClose()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <Modal title={`Consultation du ministre — ${mission.reference}`} onClose={onClose}>
      <form className="missions-modal-body" onSubmit={submit}>
        <div className="missions-modal-grid">
          <label className="missions-modal-field">
            Date et heure *
            <input type="datetime-local" style={field} required max={nowStamp()} value={form.consulte_le} onChange={set('consulte_le')} />
          </label>
          <label className="missions-modal-field">
            Moyen *
            <select style={field} value={form.moyen} onChange={set('moyen')}>
              {CONTACT_MEANS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="missions-modal-field">
          Interlocuteur *
          <input style={field} required maxLength={150} value={form.interlocuteur} onChange={set('interlocuteur')} />
        </label>
        <label className="missions-modal-field">
          Observations
          <textarea style={{ ...field, minHeight: 70 }} maxLength={1000} value={form.observations} onChange={set('observations')} />
        </label>
        {error && (
          <p className="missions-error" role="alert">
            {error}
          </p>
        )}
        <footer className="missions-actions missions-modal-foot">
          <button type="button" style={btnGhost} onClick={onClose}>
            Annuler
          </button>
          <span />
          <button type="submit" style={btnPrimary} disabled={busy || !form.interlocuteur.trim()} aria-busy={busy || undefined}>
            {busy && <Loader2 size={15} className="mi-spin" aria-hidden="true" />}
            Enregistrer
          </button>
        </footer>
      </form>
    </Modal>
  )
}
