import { useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { btnPrimary, btnGhost } from '#shared/components/ui.jsx'
import ActionModal from './ActionModal.jsx'
import { toast } from '#shared/utils/toastStore.js'
import ConsultationModal from './ConsultationModal.jsx'
import { STATUS_ACTIONS, changeStatus, statusLabel } from '../services/missionsService.js'
import { EMERGENCY } from '../services/missionValidation.js'
import { can } from '../services/missionPermissions.js'
import { btnDanger, formatDateTime as stamp } from '../utils/format.js'

// Cycle de vie d'une mission : parcours, statut courant et actions autorisées.
const PATH = ['planifiee', 'en_attente_validation', 'validee', 'en_cours', 'terminee']
const PRIMARY = new Set(['soumettre', 'valider', 'demarrer', 'reprendre', 'cloturer', 'regulariser'])
const DANGER = new Set(['refuser', 'annuler'])

const CONFIRM = {
  refuser: {
    message: 'La mission repassera au statut « Planifiée ». Le motif sera visible par le demandeur.',
    reasonLabel: 'Motif du refus',
    confirmLabel: 'Refuser la mission',
  },
  suspendre: { message: 'La mission sera suspendue jusqu’à sa reprise.', reasonLabel: 'Motif de la suspension', confirmLabel: 'Suspendre' },
  annuler: {
    message: 'L’annulation est définitive : la mission ne pourra plus être modifiée ni reprise.',
    reasonLabel: 'Motif de l’annulation',
    confirmLabel: 'Confirmer l’annulation',
  },
  cloturer: {
    message: 'La clôture est définitive : la mission passera au statut « Terminée » et ne pourra plus être modifiée.',
    confirmLabel: 'Confirmer la clôture',
  },
}


// Les actions permises et leurs blocages viennent du serveur (m.actions).
export default function WorkflowBar({ mission: m, onChange }) {
  const [pending, setPending] = useState(null)
  const [error, setError] = useState('')
  const [running, setRunning] = useState(null)
  const off = ['suspendue', 'annulee'].includes(m.status)
  // Position sur le parcours principal (une mission suspendue reste à l'étape « En cours »).
  const reached = m.status === 'suspendue' ? PATH.indexOf('en_cours') : PATH.indexOf(m.status)
  const [consulting, setConsulting] = useState(false)
  const actions = m.actions.map((a) => a.action)
  const blockers = Object.fromEntries(m.actions.map((a) => [a.action, a.blocker]))
  // Sans accès au volet sensible, l'utilisateur ne sait pas si la consultation existe : le serveur répond.
  const canConsult = m.fondement_emploi === EMERGENCY && !m.minister_consultation && can(m.rights, 'edit') && !['terminee', 'annulee'].includes(m.status)
  const run = (action, reason) =>
    changeStatus(m, action, reason).then((next) => {
      setError('')
      onChange(next)
      toast(`${m.reference} : statut « ${statusLabel(next.status)} ».`)
    })
  const click = (action) => {
    setError('')
    if (STATUS_ACTIONS[action].reason || STATUS_ACTIONS[action].confirm) setPending(action)
    else {
      setRunning(action)
      run(action)
        .catch((e) => setError(e.message))
        .finally(() => setRunning(null))
    }
  }
  const notes = [
    m.validation && ['ok', `Mission validée par ${m.validation.by} le ${stamp(m.validation.at)}.`],
    m.status === 'planifiee' && m.refusal && ['warn', `Refusée par ${m.refusal.by} le ${stamp(m.refusal.at)} — Motif : ${m.refusal.reason}`],
    m.needs_regularization && ['warn', 'Mission d’urgence démarrée avant sa validation : elle doit être régularisée.'],
    m.suspension && ['warn', `Suspendue par ${m.suspension.by} le ${stamp(m.suspension.at)} — Motif : ${m.suspension.reason}`],
    m.cancellation && ['warn', `Annulée par ${m.cancellation.by} le ${stamp(m.cancellation.at)} — Motif : ${m.cancellation.reason}`],
  ].filter(Boolean)
  const hidden = Object.keys(STATUS_ACTIONS).filter((a) => a !== 'regulariser' && STATUS_ACTIONS[a].from.includes(m.status) && !actions.includes(a))

  return (
    <section className="missions-workflow app-card" aria-label="Cycle de vie de la mission">
      <ol className="missions-path">
        {PATH.map((s, i) => {
          const state = m.status === s ? 'current' : i < reached ? 'done' : i === reached ? 'paused' : ''
          return (
            <li key={s} data-state={state || undefined} aria-current={m.status === s ? 'step' : undefined}>
              <span>{state === 'done' ? <Check size={12} /> : i + 1}</span>
              {statusLabel(s)}
            </li>
          )
        })}
        {off && (
          <li data-state="side" aria-current="step">
            <span>!</span>
            {statusLabel(m.status)}
          </li>
        )}
      </ol>

      {notes.length > 0 && (
        <ul className="missions-workflow-notes">
          {notes.map(([tone, text]) => (
            <li key={text} data-tone={tone}>
              {text}
            </li>
          ))}
        </ul>
      )}

      {(actions.length > 0 || hidden.length > 0 || canConsult) && (
        <div className="missions-workflow-actions">
          {actions.map((a) => {
            const blocker = blockers[a]
            const style = PRIMARY.has(a)
              ? btnPrimary
              : DANGER.has(a)
                ? btnDanger
                : btnGhost
            return (
              <button
                key={a}
                type="button"
                style={style}
                disabled={!!blocker || !!running}
                aria-busy={running === a || undefined}
                title={blocker || undefined}
                onClick={() => click(a)}
              >
                {running === a && <Loader2 size={15} className="mi-spin" aria-hidden="true" />}
                {STATUS_ACTIONS[a].label}
              </button>
            )
          })}
          {canConsult && (
            <button type="button" style={btnGhost} onClick={() => setConsulting(true)}>
              Enregistrer la consultation du ministre
            </button>
          )}
          {[...new Set(Object.values(blockers).filter(Boolean))].map((b) => (
            <small key={b} className="missions-hint">
              {b}
            </small>
          ))}
          {hidden.length > 0 && (
            <small className="missions-hint">
              {hidden.map((a) => STATUS_ACTIONS[a].label).join(', ')} : non autorisé pour votre rôle.
            </small>
          )}
        </div>
      )}
      {error && (
        <p className="missions-error" role="alert">
          {error}
        </p>
      )}

      {pending && (
        <ActionModal
          title={`${STATUS_ACTIONS[pending].label} — ${m.reference}`}
          danger={DANGER.has(pending)}
          {...CONFIRM[pending]}
          onConfirm={(reason) => run(pending, reason)}
          onClose={() => setPending(null)}
        />
      )}
      {consulting && <ConsultationModal mission={m} onSaved={onChange} onClose={() => setConsulting(false)} />}
    </section>
  )
}
