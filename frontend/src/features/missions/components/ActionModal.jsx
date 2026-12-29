import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Modal, inputStyle, btnPrimary, btnGhost } from '#shared/components/ui.jsx'
import { MIN_REASON } from '../services/missionsService.js'

// Confirmation d'une action sensible, avec motif obligatoire si demandé.
// onConfirm(reason) renvoie une Promise ; l'erreur éventuelle s'affiche ici.
export default function ActionModal({ title, message, reasonLabel, confirmLabel, danger, onConfirm, onClose }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const short = reasonLabel && reason.trim().length < MIN_REASON
  const submit = async (e) => {
    e.preventDefault()
    if (short) return setError(`Motif obligatoire (${MIN_REASON} caractères minimum).`)
    setBusy(true)
    try {
      await onConfirm(reason.trim())
      onClose()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form className="missions-modal-body" onSubmit={submit}>
        {message && <p className="missions-text">{message}</p>}
        {reasonLabel && (
          <label className="missions-modal-field" data-valid={!short || undefined}>
            {reasonLabel} *
            <textarea
              style={{ ...inputStyle, width: '100%', minHeight: 90, resize: 'vertical' }}
              value={reason}
              maxLength={500}
              autoFocus
              aria-invalid={!!error && short}
              aria-describedby="reason-count"
              onChange={(e) => {
                setReason(e.target.value)
                setError('')
              }}
            />
            <small id="reason-count" className="missions-count" aria-live="polite">
              {short ? `${reason.trim().length} / ${MIN_REASON} caractères minimum` : 'Motif suffisant'}
            </small>
          </label>
        )}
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
          <button
            type="submit"
            disabled={busy}
            aria-busy={busy || undefined}
            style={danger ? { ...btnPrimary, background: '#b23b3b', borderColor: '#9c3030' } : btnPrimary}
          >
            {busy && <Loader2 size={15} className="mi-spin" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </footer>
      </form>
    </Modal>
  )
}
