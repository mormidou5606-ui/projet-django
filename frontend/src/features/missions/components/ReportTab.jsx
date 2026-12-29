import { useState } from 'react'
import { Plus, Trash2, Save, Send, FileText, Paperclip, Loader2 } from 'lucide-react'
import { Badge, inputStyle, btnPrimary, btnGhost } from '#shared/components/ui.jsx'
import ActionModal from './ActionModal.jsx'
import {
  EMPTY_REPORT,
  REPORT_STATUSES,
  OBJECTIVE_LEVELS,
  INCIDENT_LEVELS,
  STATUS_COLORS,
  reportEditable,
  documentPath,
  saveReport,
  reviewReport,
} from '../services/missionsService.js'
import { download } from '#shared/api/download.js'
import { toast } from '#shared/utils/toastStore.js'
import { MAX_FILE_MB, MAX_REPORT_ATTACHMENTS, REPORT_TEXT_MAX } from '../services/missionValidation.js'
import { can } from '../services/missionPermissions.js'
import { Empty } from './common.jsx'
import { btnDanger, formatDateTime as stamp, formatSize as size, nowStamp } from '../utils/format.js'

// Étape 6 : compte rendu de mission — saisie, brouillon, soumission, validation hiérarchique.
const label = (list, v) => list.find((o) => o.value === v)?.label || '—'

const MESSAGES = {
  required: 'Champ obligatoire.',
  too_short: 'Texte trop court.',
  too_long_text: `${REPORT_TEXT_MAX} caractères au maximum.`,
  end_before_start: 'La fin effective ne peut pas précéder le début de la mission.',
  end_future: 'La fin effective ne peut pas être dans le futur.',
  too_many: `${MAX_REPORT_ATTACHMENTS} pièces jointes au maximum.`,
  file_type: 'Format accepté : PDF, JPG ou PNG.',
  file_size: `Taille maximale : ${MAX_FILE_MB} Mo par fichier.`,
}
const message = (code) =>
  code?.startsWith('incident_') ? `Incident n° ${Number(code.slice(9)) + 1} : date (pendant la mission), niveau et description requis.` : MESSAGES[code] || code // texte renvoyé par le serveur

export default function ReportTab({ mission: m, onChange }) {
  const report = m.report
  const [form, setForm] = useState(() => ({ ...EMPTY_REPORT, ...structuredClone(report || {}) }))
  const [errors, setErrors] = useState({})
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [review, setReview] = useState(null) // 'valider' | 'refuser'
  const [busy, setBusy] = useState('') // 'draft' | 'submit' pendant l'enregistrement

  if (!report)
    return m.status === 'annulee' ? (
      <Empty>Mission annulée avant son démarrage : aucun compte rendu.</Empty>
    ) : (
      <Empty>Le compte rendu sera disponible une fois la mission démarrée.</Empty>
    )

  const editable = reportEditable(m) && can(m.rights, 'report_write')
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors(({ [k]: _drop, ...rest }) => rest)
    setNotice('')
  }
  const act = (fn, ok, key) => {
    setError('')
    setNotice('')
    setBusy(key)
    return fn().finally(() => setBusy('')).then(
      (next) => {
        setErrors({})
        setForm({ ...EMPTY_REPORT, ...structuredClone(next.report) })
        setNotice(ok)
        onChange(next)
      },
      (e) => {
        setErrors(e.fields || {})
        setError(e.message)
      },
    )
  }
  const err = (k) =>
    errors[k] && (
      <small className="missions-error" role="alert">
        {message(errors[k])}
      </small>
    )
  const field = { ...inputStyle, width: '100%', boxSizing: 'border-box' }
  const area = { ...field, minHeight: 84, resize: 'vertical', fontWeight: 500 }

  return (
    <div className="missions-report">
      <header className="missions-report-status">
        <Badge value={report.status} label={label(REPORT_STATUSES, report.status)} colors={STATUS_COLORS} />
        <dl>
          {m.started_at && (
            <div>
              <dt>Début réel</dt>
              <dd>{stamp(m.started_at)}</dd>
            </div>
          )}
          {report.submitted_at && (
            <div>
              <dt>Soumis</dt>
              <dd>
                {report.submitted_by} · {stamp(report.submitted_at)}
              </dd>
            </div>
          )}
          {report.reviewed_at && (
            <div>
              <dt>{report.status === 'refuse' ? 'Refusé' : report.status === 'valide' ? 'Validé' : 'Dernier examen'}</dt>
              <dd>
                {report.reviewed_by} · {stamp(report.reviewed_at)}
              </dd>
            </div>
          )}
        </dl>
      </header>
      {report.status === 'refuse' && report.refusal_reason && (
        <p className="missions-callout" data-tone="warn" role="note">
          <b>Motif du refus :</b> {report.refusal_reason}
          {editable && <> — corrigez le compte rendu puis soumettez-le à nouveau.</>}
        </p>
      )}
      {report.status === 'brouillon' && report.refusal_reason && (
        <p className="missions-callout" data-tone="warn" role="note">
          <b>Dernier refus :</b> {report.refusal_reason}
        </p>
      )}
      {report.status === 'soumis' && (
        <div className="missions-callout" data-tone="info">
          <span>Compte rendu en attente de validation hiérarchique.</span>
          {can(m.rights, 'report_review') ? (
            <span className="missions-callout-actions">
              <button type="button" style={btnDanger} onClick={() => setReview('refuser')}>
                Refuser
              </button>
              <button type="button" style={btnPrimary} onClick={() => setReview('valider')}>
                Valider le compte rendu
              </button>
            </span>
          ) : (
            <small>Validation réservée à l’échelon compétent.</small>
          )}
        </div>
      )}
      {notice && (
        <p className="missions-notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="missions-error" role="alert">
          {error}
        </p>
      )}

      {editable ? (
        <form className="missions-report-form" onSubmit={(e) => e.preventDefault()} noValidate>
          <div className="missions-grid">
            <label>
              Date et heure de fin effective *
              <input
                type="datetime-local"
                style={field}
                value={form.actual_end_at}
                min={m.started_at || m.start_at}
                max={nowStamp()}
                onChange={(e) => set('actual_end_at', e.target.value)}
                aria-invalid={!!errors.actual_end_at}
              />
              {err('actual_end_at')}
            </label>
            <label>
              Objectifs *
              <select style={field} value={form.objectives} onChange={(e) => set('objectives', e.target.value)} aria-invalid={!!errors.objectives}>
                <option value="">—</option>
                {OBJECTIVE_LEVELS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              {err('objectives')}
            </label>
          </div>
          <label>
            Résultat de la mission *
            <textarea style={area} maxLength={REPORT_TEXT_MAX} value={form.result} onChange={(e) => set('result', e.target.value)} aria-invalid={!!errors.result} />
            {err('result')}
          </label>
          {['partiels', 'non_atteints'].includes(form.objectives) && (
            <label>
              Objectifs non atteints : précisions *
              <textarea
                style={area}
                maxLength={REPORT_TEXT_MAX}
                value={form.objectives_detail}
                onChange={(e) => set('objectives_detail', e.target.value)}
                aria-invalid={!!errors.objectives_detail}
              />
              {err('objectives_detail')}
            </label>
          )}

          <fieldset className="missions-incidents-edit">
            <legend>Incidents constatés</legend>
            {form.incidents.length === 0 && <p className="missions-hint">Aucun incident saisi.</p>}
            {form.incidents.map((inc, i) => (
              <div key={i} className="missions-incident-row">
                <input
                  type="datetime-local"
                  style={field}
                  value={inc.at}
                  min={m.started_at || m.start_at}
                  max={nowStamp()}
                  aria-label={`Date de l’incident ${i + 1}`}
                  onChange={(e) => set('incidents', form.incidents.map((x, j) => (j === i ? { ...x, at: e.target.value } : x)))}
                />
                <select
                  style={field}
                  value={inc.level}
                  aria-label={`Niveau de l’incident ${i + 1}`}
                  onChange={(e) => set('incidents', form.incidents.map((x, j) => (j === i ? { ...x, level: e.target.value } : x)))}
                >
                  {INCIDENT_LEVELS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <input
                  style={field}
                  value={inc.text}
                  maxLength={300}
                  placeholder="Description"
                  aria-label={`Description de l’incident ${i + 1}`}
                  onChange={(e) => set('incidents', form.incidents.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                />
                <button
                  type="button"
                  style={btnDanger}
                  aria-label={`Supprimer l’incident ${i + 1}`}
                  onClick={() => set('incidents', form.incidents.filter((_, j) => j !== i))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button type="button" style={btnGhost} onClick={() => set('incidents', [...form.incidents, { at: nowStamp(), level: 'faible', text: '' }])}>
              <Plus size={14} /> Ajouter un incident
            </button>
            {err('incidents')}
          </fieldset>

          <label>
            Observations du chef de mission *
            <textarea style={area} maxLength={REPORT_TEXT_MAX} value={form.observations} onChange={(e) => set('observations', e.target.value)} aria-invalid={!!errors.observations} />
            {err('observations')}
          </label>
          <label>
            Recommandations
            <textarea style={area} maxLength={REPORT_TEXT_MAX} value={form.recommendations} onChange={(e) => set('recommendations', e.target.value)} />
            {err('recommendations')}
          </label>

          <fieldset className="missions-incidents-edit">
            <legend>Pièces jointes</legend>
            {form.attachments.map((d, i) => (
              <div key={d.name + i} className="missions-doc">
                <FileText size={18} />
                <span>
                  {d.name}
                  <small>{size(d.size || 0)}</small>
                </span>
                <button type="button" style={btnDanger} aria-label={`Retirer ${d.name}`} onClick={() => set('attachments', form.attachments.filter((_, j) => j !== i))}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <label className="missions-file">
              <Paperclip size={14} /> Ajouter des fichiers (PDF, JPG, PNG — {MAX_FILE_MB} Mo max.)
              <input
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(e) => {
                  set('attachments', [...form.attachments, ...e.target.files])
                  e.target.value = ''
                }}
              />
            </label>
            {err('attachments')}
          </fieldset>

          <footer className="missions-actions">
            <small className="missions-hint">* obligatoire pour la soumission</small>
            <span />
            <button type="button" style={btnGhost} disabled={!!busy} aria-busy={busy === 'draft' || undefined} onClick={() => act(() => saveReport(m, form), 'Brouillon enregistré.', 'draft')}>
              {busy === 'draft' ? <Loader2 size={15} className="mi-spin" aria-hidden="true" /> : <Save size={15} />} Enregistrer le brouillon
            </button>
            {can(m.rights, 'report_submit') && (
              <button type="button" style={btnPrimary} disabled={!!busy} aria-busy={busy === 'submit' || undefined} onClick={() => act(() => saveReport(m, form, true), 'Compte rendu soumis pour validation.', 'submit')}>
                {busy === 'submit' ? <Loader2 size={15} className="mi-spin" aria-hidden="true" /> : <Send size={15} />} Soumettre pour validation
              </button>
            )}
          </footer>
        </form>
      ) : (
        <ReadOnly report={report} mission={m} />
      )}

      {review && (
        <ActionModal
          title={review === 'valider' ? `Valider le compte rendu — ${m.reference}` : `Refuser le compte rendu — ${m.reference}`}
          message={
            review === 'valider'
              ? 'Le compte rendu sera verrouillé. La mission pourra ensuite être clôturée.'
              : 'Le compte rendu sera renvoyé au chef de mission pour correction.'
          }
          reasonLabel={review === 'refuser' ? 'Motif du refus' : undefined}
          confirmLabel={review === 'valider' ? 'Valider' : 'Refuser le compte rendu'}
          danger={review === 'refuser'}
          onConfirm={(reason) =>
            reviewReport(m, review, reason).then((next) => {
              setForm({ ...EMPTY_REPORT, ...structuredClone(next.report) })
              setNotice(review === 'valider' ? 'Compte rendu validé.' : 'Compte rendu refusé.')
              onChange(next)
            })
          }
          onClose={() => setReview(null)}
        />
      )}
    </div>
  )
}

function ReadOnly({ report: r, mission: m }) {
  const blank = (v) => (v ? <p className="missions-text">{v}</p> : <Empty>Non renseigné.</Empty>)
  return (
    <div className="missions-report-view">
      <dl className="missions-detail">
        <div>
          <dt>Fin effective</dt>
          <dd>{stamp(r.actual_end_at)}</dd>
        </div>
        <div>
          <dt>Objectifs</dt>
          <dd>{label(OBJECTIVE_LEVELS, r.objectives)}</dd>
        </div>
      </dl>
      <h3>Résultat de la mission</h3>
      {blank(r.result)}
      {r.objectives_detail && (
        <>
          <h3>Objectifs non atteints</h3>
          {blank(r.objectives_detail)}
        </>
      )}
      <h3>Incidents constatés</h3>
      {r.incidents.length ? (
        <ul className="missions-incidents">
          {r.incidents.map((inc, i) => (
            <li key={i}>
              <Badge value={inc.level} label={label(INCIDENT_LEVELS, inc.level)} />
              <time>{stamp(inc.at)}</time>
              <span>{inc.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Aucun incident signalé.</Empty>
      )}
      <h3>Observations du chef de mission</h3>
      {blank(r.observations)}
      <h3>Recommandations</h3>
      {blank(r.recommendations)}
      <h3>Pièces jointes</h3>
      {r.attachments.length ? (
        r.attachments.map((d, i) => (
          <div key={d.name + i} className="missions-doc">
            <FileText size={18} />
            <span>
              {d.name}
              <small>{size(d.size || 0)}</small>
            </span>
            <button type="button" style={btnGhost} onClick={() => download(documentPath(d), undefined, d.name).catch((e) => toast(e.message, { tone: 'error' }))}>
              Télécharger
            </button>
          </div>
        ))
      ) : (
        <Empty>Aucune pièce jointe.</Empty>
      )}
      {['en_cours', 'suspendue'].includes(m.status) && r.status === 'soumis' && (
        <p className="missions-hint">Le compte rendu ne peut plus être modifié pendant la validation.</p>
      )}
    </div>
  )
}
