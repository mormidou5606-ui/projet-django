import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2 } from 'lucide-react'
import { Field, Modal, Spinner, btnGhost, btnPrimary, inputStyle } from '#shared/components/ui.jsx'
import PositionMap from './PositionMap.jsx'
import { toast } from '#shared/utils/toastStore.js'
import { useResource } from '#shared/hooks/useResource.js'
import { FA_CATEGORIES, FA_STATUS, faCategory } from '../utils/faPoi.js'
import { getPoi, listCommunes, listProvinces, listRegions, savePoi } from '../services/poiService.js'
import '../styles/poi-dialogs.css'

const EMPTY = { nom: '', categorie: '', region: '', province: '', commune: '', latitude: '', longitude: '', description: '', source: '', source_url: '', statut: 'a_verifier', date_verification: '' }
const NULLABLE = ['region', 'province', 'commune', 'latitude', 'longitude', 'date_verification']
const field = { ...inputStyle, width: '100%' }

// Création (pk absent) ou modification d'un site. Réservé aux administrateurs.
export default function PoiForm({ pk, onSaved, onClose }) {
  const [form, setForm] = useState(pk ? null : EMPTY)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!pk) return
    let active = true
    getPoi(pk).then(
      (poi) => active && setForm(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, poi[k] ?? '']))),
      (e) => active && setMessage(e.message),
    )
    return () => {
      active = false
    }
  }, [pk])

  const set = useCallback((patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))))
  }, [])
  const submit = async (e) => {
    e.preventDefault()
    if ((form.latitude === '') !== (form.longitude === '')) return setErrors({ latitude: 'Renseignez les deux coordonnées, ou aucune.' })
    setBusy(true)
    setMessage('')
    try {
      const data = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, NULLABLE.includes(k) && v === '' ? null : v]))
      // La date de vérification est fixée par le serveur quand le site n'est pas vérifié.
      if (data.statut !== 'verifie') data.date_verification = null
      await savePoi(pk, data)
      toast(pk ? 'Site modifié.' : 'Site ajouté.')
      onSaved()
      onClose()
    } catch (err) {
      // Le serveur nomme « position » ce que le formulaire saisit en deux champs.
      const { position, ...rest } = err.fields || {}
      setErrors(position ? { latitude: position, ...rest } : rest)
      setMessage(err.message)
      setBusy(false)
    }
  }

  return createPortal(
    <Modal title={pk ? 'Modifier le site' : 'Ajouter un site'} onClose={onClose} wide>
      {!form ? message ? <p className="poi-error" role="alert">{message}</p> : <Spinner /> : <Fields {...{ form, set, errors, message, busy, submit, onClose }} />}
    </Modal>,
    document.body,
  )
}

function Fields({ form, set, errors, message, busy, submit, onClose }) {
  const { data: regions, error } = useResource(listRegions, '')
  const { data: provinces } = useResource(listProvinces, form.region)
  const { data: communes } = useResource(listCommunes, form.province)
  const text = (k) => ({ style: field, value: form[k], 'aria-invalid': Boolean(errors[k]), onChange: (e) => set({ [k]: e.target.value }) })
  const number = (k) => ({ ...text(k), type: 'number', step: 'any', onChange: (e) => set({ [k]: e.target.value === '' ? '' : Number(e.target.value) }) })
  const pick = (k, reset) => ({ ...text(k), onChange: (e) => set({ [k]: Number(e.target.value) || '', ...reset }) })
  const err = (k) => errors[k] && <small className="poi-error" role="alert">{errors[k]}</small>
  const options = (list) => (list || []).map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)
  return (
    <form className="poi-form" onSubmit={submit}>
      <div className="poi-grid">
        <Field label="Nom *"><input {...text('nom')} required maxLength={200} />{err('nom')}</Field>
        <Field label="Catégorie *">
          <select {...text('categorie')} required>
            <option value="">—</option>
            {FA_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          {err('categorie')}
        </Field>
        <Field label="Région">
          <select {...pick('region', { province: '', commune: '' })}><option value="">Déduite de la position</option>{options(regions)}</select>
          {err('region')}
          {error && <small className="poi-error" role="alert">{error}</small>}
        </Field>
        <Field label="Province ou préfecture">
          <select {...pick('province', { commune: '' })} disabled={!form.region}><option value="">—</option>{options(provinces)}</select>
          {err('province')}
        </Field>
        <Field label="Commune">
          <select {...pick('commune')} disabled={!form.province}><option value="">—</option>{options(communes)}</select>
          {err('commune')}
        </Field>
        <Field label="Statut">
          <select {...text('statut')}>{Object.entries(FA_STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          {err('statut')}
        </Field>
        <Field label="Latitude"><input {...number('latitude')} />{err('latitude')}</Field>
        <Field label="Longitude"><input {...number('longitude')} />{err('longitude')}</Field>
        <Field label="Source *"><input {...text('source')} required maxLength={300} />{err('source')}</Field>
        <Field label="Lien de la source"><input {...text('source_url')} type="url" maxLength={500} placeholder="https://" />{err('source_url')}</Field>
        {form.statut === 'verifie' && <Field label="Date de vérification"><input {...text('date_verification')} type="date" />{err('date_verification')}</Field>}
      </div>
      <Field label="Description"><textarea {...text('description')} rows={3} maxLength={2000} />{err('description')}</Field>
      <small>Cliquez sur la carte pour choisir la position. N’indiquez que des lieux publics ou autorisés.</small>
      <PositionMap
        position={form.latitude !== '' && form.longitude !== '' ? { lat: form.latitude, lng: form.longitude } : null}
        color={faCategory(form.categorie)?.color}
        onPick={({ lat, lng }) => set({ latitude: lat, longitude: lng })}
      />
      {message && <p className="poi-error" role="alert">{message}</p>}
      <footer className="poi-actions">
        <button type="button" style={btnGhost} onClick={onClose}>Annuler</button>
        <button type="submit" style={btnPrimary} disabled={busy} aria-busy={busy || undefined}>
          {busy && <Loader2 size={14} className="mi-spin" aria-hidden="true" />} Enregistrer
        </button>
      </footer>
    </form>
  )
}
