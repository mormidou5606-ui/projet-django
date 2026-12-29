import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2 } from 'lucide-react'
import { Modal, btnGhost, btnPrimary } from '#shared/components/ui.jsx'
import { toast } from '#shared/utils/toastStore.js'
import { FA_MAX_BYTES } from '../utils/faPoi.js'
import { importPois } from '../services/poiService.js'
import '../styles/poi-dialogs.css'

const STATES = { valide: 'Valide', invalide: 'Invalide', doublon: 'Doublon' }
const MAX_ROWS = 100
const reason = (l) => [...Object.entries(l.erreurs || {}).map(([k, v]) => `${k} : ${[v].flat().join(' ')}`), l.message].filter(Boolean).join(' · ')

// Import en deux temps : aperçu (rien n'est enregistré), puis confirmation.
export default function PoiImport({ onDone, onClose }) {
  const [file, setFile] = useState(null)
  const [report, setReport] = useState(null)
  const [skip, setSkip] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const send = async (chosen, options) => {
    setError('')
    setBusy(true)
    try {
      const result = await importPois(chosen, options)
      if (result.importe) {
        toast(`${result.crees} site(s) importé(s).`)
        onDone()
        onClose()
        return
      }
      setReport(result)
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }
  const choose = (e) => {
    const chosen = e.target.files[0]
    if (!chosen) return
    setFile(chosen)
    setReport(null)
    setSkip(false)
    if (chosen.size > FA_MAX_BYTES) return setError('Fichier trop volumineux (5 Mo au maximum).')
    send(chosen)
  }
  const faulty = report?.lignes.filter((l) => l.statut !== 'valide') || []
  const ready = report && report.valides > 0 && (!report.invalides || skip)

  return createPortal(
    <Modal title="Importer des sites" onClose={onClose} wide>
      <div className="poi-form">
        <small>
          Formats : CSV, Excel (.xlsx) ou GeoJSON, 5 Mo et 1 000 lignes au maximum. Colonnes obligatoires : nom, categorie, source. Colonnes facultatives : latitude, longitude, region, province, commune, identifiant, description, source_url, statut,
          date_verification.
        </small>
        <input type="file" accept=".csv,.xlsx,.geojson,.json" onChange={choose} disabled={busy} aria-label="Fichier à importer" />
        {busy && (
          <p role="status">
            <Loader2 size={14} className="mi-spin" aria-hidden="true" /> {report ? 'Import en cours…' : 'Analyse du fichier…'}
          </p>
        )}
        {error && <p className="poi-error" role="alert">{error}</p>}
        {report && (
          <>
            <p role="status">
              <b>{report.valides}</b> valide(s) · <b>{report.doublons}</b> doublon(s), non importé(s) · <b>{report.invalides}</b> invalide(s), sur {report.total} ligne(s). Rien n’est encore enregistré.
            </p>
            {report.colonnes_ignorees.length > 0 && <small>Colonnes ignorées : {report.colonnes_ignorees.join(', ')}.</small>}
            {faulty.length > 0 && (
              <div className="poi-report">
                <table>
                  <thead>
                    <tr>
                      <th>Ligne</th>
                      <th>Nom</th>
                      <th>État</th>
                      <th>Raison</th>
                    </tr>
                  </thead>
                  <tbody>
                    {faulty.slice(0, MAX_ROWS).map((l) => (
                      <tr key={l.ligne}>
                        <td>{l.ligne}</td>
                        <td>{l.nom || '—'}</td>
                        <td>{STATES[l.statut]}</td>
                        <td>{reason(l)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {faulty.length > MAX_ROWS && <small>… et {faulty.length - MAX_ROWS} autre(s) ligne(s).</small>}
              </div>
            )}
            {report.invalides > 0 && report.valides > 0 && (
              <label className="poi-check">
                <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} /> Importer les lignes valides et laisser les lignes invalides
              </label>
            )}
          </>
        )}
        <footer className="poi-actions">
          <button type="button" style={btnGhost} onClick={onClose}>
            Annuler
          </button>
          <button type="button" style={btnPrimary} disabled={!ready || busy} onClick={() => send(file, { empreinte: report.empreinte, confirmer: true, ignorer: skip })}>
            Importer {report ? `(${report.valides})` : ''}
          </button>
        </footer>
      </div>
    </Modal>,
    document.body,
  )
}
