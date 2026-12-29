import RegisterInsights from './RegisterInsights.jsx'
import {TitleBand} from './TitleBand.jsx'
import {useWords} from '../i18n/useWords.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import api,{allPages} from '../api/client.js'
import { useAuth } from '../auth/AuthProvider.jsx'
import { moroccanCities } from '../data/places.js'
import { DataTable, Field, Modal, Spinner, Card, btnPrimary, btnGhost, inputStyle, fmtDate } from './ui.jsx'
import { useLang } from '../i18n/i18n.jsx'
import { useOpt, useTr } from './ui.jsx'

import { localInput as toLocalInput, saveInstant } from '../utils/dates.js'
import { matches, tableValue } from '../utils/table.js'
import {RefreshCw,FilterX} from 'lucide-react'

// Transforme les erreurs DRF en texte lisible : {champ: ["msg"]} → "Champ : msg"
export function formatApiError(err, fallback = 'Une erreur est survenue') {
  const data = err?.response?.data
  if (!data) return err?.response ? `Erreur ${err.response.status}` : fallback
  if (typeof data === 'string') return data
  const flat = data.errors && typeof data.errors === 'object' ? data.errors : data
  const parts = Object.entries(flat).map(([key, val]) => {
    const msgs = Array.isArray(val) ? val.join(', ') : String(val)
    return key === 'detail' || key === 'non_field_errors' ? msgs : `${key} : ${msgs}`
  })
  return parts.join(' — ') || fallback
}

export default function CrudPage({ title, subtitle, icon: Icon, endpoint, columns, fields = [], filters = [], detailFields }) {
  const { user } = useAuth()
  const { t } = useLang()
  const tRef = useRef(t)
  useEffect(() => {
    tRef.current = t
  }, [t])
  const optLabel = useOpt()
  const tr = useTr()
  const canManage = user?.profile?.role === 'admin'
  const [rows, setRows] = useState([])
  const w=useWords()
  const [term,setTerm]=useState('')
  const [updated,stamp]=useState(null)
  const shown=term.trim()?rows.filter(row=>matches(columns.map(({key})=>{
   const v=tableValue(row,key)
   const label=typeof v==='string'&&['type','status','role','profile','severity','level','priority','mission'].includes(key)?optLabel(v):''
   return [v,label,row[key+'_display']].join(' ')
  }).join(' '),term)):rows
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // null | {} new | row edit
  const [form, setForm] = useState({})
  const [filterValues, setFilterValues] = useState({})
  const [refreshToken, setRefreshToken] = useState(0)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [lookupCache, setLookupCache] = useState({})
  const [viewing, setViewing] = useState(null)
  const [geoSugg, setGeoSugg] = useState({})
  const [geoBusy, setGeoBusy] = useState({})

  const fetchRows = useCallback((signal) => {
    const params = { ...Object.fromEntries(Object.entries(filterValues).filter(([, v]) => v !== '' && v != null)) }
    return allPages(endpoint, { params, signal })
  }, [endpoint, filterValues])

  useEffect(() => {
    const controller = new AbortController()
    fetchRows(controller.signal)
      .then((res) => {
        if(controller.signal.aborted)return
        stamp(new Date())
        setRows(res.data.results ?? res.data)
        setError('')
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(formatApiError(err, tRef.current('common.load_error')))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [fetchRows, refreshToken])

  useEffect(() => {
    const reconnect = () => setRefreshToken(token => token + 1)
    window.addEventListener('online', reconnect)
    return () => window.removeEventListener('online', reconnect)
  }, [])

  // charge les options des champs select/fk
  useEffect(() => {
    fields.forEach((f) => {
      if ((f.type === 'select' || f.type === 'fk' || f.type === 'multi') && f.optionsEndpoint && !lookupCache[f.name]) {
        allPages(f.optionsEndpoint)
          .then((res) => {
            const list = res.data.results ?? res.data
            setLookupCache((c) => ({ ...c, [f.name]: list }))
          })
          .catch((err) => setError(formatApiError(err, tRef.current('common.load_error'))))
      }
    })
  }, [fields, lookupCache, refreshToken])

  const openCreate = () => {
    const init = {}
    fields.forEach((f) => {
      init[f.name] = f.type === 'multi' ? [] : f.type === 'checkbox' ? false : f.default ?? ''
    })
    setForm(init)
    setFormError('')
    setEditing({})
  }

  const openEdit = useCallback((row) => {
    const data = { ...row }
    fields.forEach((f) => {
      if (f.type === 'datetime') data[f.name] = toLocalInput(row[f.name])
      if (f.type === 'multi') data[f.name] = (row[f.name] ?? row.members ?? []).map((u) => (typeof u === 'object' ? u.id : u))
      if (f.type === 'fk') data[f.name] = row[f.name] ?? ''
      if (f.type === 'checkbox') data[f.name] = !!row[f.name]
    })
    setForm(data)
    setFormError('')
    setEditing(row)
  }, [fields])

  const set = (name, value) => setForm((f) => ({ ...f, [name]: value }))

  const toggleMulti = (name, id) =>
    setForm((f) => {
      const arr = f[name] || []
      return { ...f, [name]: arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id] }
    })

  const save = async () => {
    setSaving(true)
    setFormError('')
    try {
      const payload = { ...form }
      fields.forEach((f) => {
        if (f.type === 'datetime') payload[f.name] = saveInstant(form[f.name],editing?.[f.name])
        if (f.type === 'number') payload[f.name] = form[f.name] == null || form[f.name] === '' ? null : Number(form[f.name])
        if (f.type === 'fk' && payload[f.name] === '') payload[f.name] = null
      })
      const writeFields = fields.filter((f) => f.write !== false).map((f) => f.name)
      const data = Object.fromEntries(writeFields.filter((k) => k in payload).map((k) => [k, payload[k]]))
      if (editing.id) {
        await api.patch(`${endpoint}${editing.id}/`, data)
      } else {
        await api.post(endpoint, data)
      }
      setEditing(null)
      stamp(null)
      setRows([])
      setLoading(true)
      setRefreshToken((token) => token + 1)
    } catch (err) {
      setFormError(formatApiError(err, t('common.load_error')))
    } finally {
      setSaving(false)
    }
  }

  const remove = useCallback(async (row) => {
    if (!window.confirm(`Supprimer « ${row.title || row.name || row.username || '#' + row.id} » ?`)) return
    try {
      await api.delete(`${endpoint}${row.id}/`)
      stamp(null)
      setRows([])
      setLoading(true)
      setRefreshToken((token) => token + 1)
    } catch (err) {
      setError(formatApiError(err, t('common.load_error')))
    }
  }, [endpoint, t])


  // Valeur affichée dans la modale Détails
  const displayValue = (f, row) => {
    const v = row[f.name]
    if (v == null || v === '') return '—'
    if (f.type === 'select') {
      const opt = (f.options || []).find((o) => o.value === v)
      return opt ? optLabel(opt) : v
    }
    if (f.type === 'fk') {
      const opts = lookupCache[f.name] || []
      const o = opts.find((x) => x.id === v)
      return o ? (o[f.labelField || 'username'] || o.name || o.username) : `#${v}`
    }
    if (f.type === 'multi') {
      const opts = lookupCache[f.name] || []
      return (v || []).map((id) => {
        const o = opts.find((x) => x.id === id)
        return o ? (o.username || o.name) : `#${id}`
      }).join(', ') || '—'
    }
    if (f.type === 'checkbox') return v ? 'Oui' : 'Non'
    if (f.type === 'datetime') return fmtDate(v)
    return String(v)
  }

  const renderField = (f) => {
    const val = form[f.name]
    switch (f.type) {
      case 'textarea':
        return <textarea style={{ ...inputStyle, minHeight: 70 }} value={val ?? ''} onChange={(e) => set(f.name, e.target.value)} />
      case 'select':
        return (
          <select style={inputStyle} value={val ?? ''} onChange={(e) => set(f.name, e.target.value)}>
            <option value="">—</option>
            {(f.options || []).map((o) => <option key={o.value} value={o.value}>{optLabel(o)}</option>)}
          </select>
        )
      case 'fk': {
        const opts = lookupCache[f.name] || []
        return (
          <select style={inputStyle} value={val ?? ''} onChange={(e) => set(f.name, e.target.value ? Number(e.target.value) : '')}>
            <option value="">—</option>
            {opts.map((o) => <option key={o.id} value={o.id}>{o[f.labelField || 'username'] || o.name || o.username}</option>)}
          </select>
        )
      }
      case 'multi': {
        const opts = lookupCache[f.name] || []
        const selected = val || []
        return (
          <div style={{ maxHeight: 160, overflowY: 'auto', border: '1px solid var(--border,#d1d5db)', borderRadius: 8, padding: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {opts.map((o) => (
              <label key={o.id} style={{ display: 'flex', gap: 8, fontSize: 13, fontWeight: 400 }}>
                <input type="checkbox" checked={selected.includes(o.id)} onChange={() => toggleMulti(f.name, o.id)} />
                {o.username} {o.first_name} {o.last_name}
              </label>
            ))}
            {!opts.length && <span style={{ fontSize: 13 }}>{t('common.loading')}</span>}
          </div>
        )
      }
      case 'checkbox':
        return <input type="checkbox" checked={!!val} onChange={(e) => set(f.name, e.target.checked)} style={{ width: 18, height: 18 }} />
      case 'address': {
        const sugg = geoSugg[f.name] || []
        const busy = !!geoBusy[f.name]
        const onAddrChange = (value) => {
          set(f.name, value)
          if (value.trim().length < 3) {
            setGeoSugg((s) => ({ ...s, [f.name]: [] }))
            return
          }
          setGeoSugg(prev=>({...prev,[f.name]:[]}))
        }
        const searchExternal=async()=>{
          const value=String(val??'').trim()
          if(value.length<3||busy||!window.confirm(w('Envoyer cette adresse à OpenStreetMap ? Utilisez uniquement un lieu public.','إرسال هذا العنوان إلى OpenStreetMap؟ استخدم مكاناً عاماً فقط.','Send this address to OpenStreetMap? Use a public place only.')))return
            setGeoBusy((g) => ({ ...g, [f.name]: true }))
            try {
              const res = await fetch(
                `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=ma&limit=5&q=${encodeURIComponent(value)}`,
                {referrerPolicy:'no-referrer',credentials:'omit'}
              )
              const data = await res.json()
              setGeoSugg((s) => ({ ...s, [f.name]: Array.isArray(data) ? data : [] }))
            } catch {
              setGeoSugg((s) => ({ ...s, [f.name]: [] }))
            } finally {
              setGeoBusy((g) => ({ ...g, [f.name]: false }))
            }
        }
        const pickSuggestion = (s) => {
          setGeoSugg((prev) => ({ ...prev, [f.name]: [] }))
          if ('latitude' in form) set('latitude', Number(s.lat))
          if ('longitude' in form) set('longitude', Number(s.lon))
        }
        return (
          <div style={{ position: 'relative' }}>
            <input
              style={inputStyle}
              list="moroccan-cities"
              placeholder="Ex : Casablanca, Quartier X…"
              value={val ?? ''}
              onChange={(e) => onAddrChange(e.target.value)}
            />
            <button type="button" disabled={busy||String(val??'').trim().length<3} style={btnGhost} onClick={searchExternal}>{w('Chercher un lieu public','بحث عن مكان عام','Search public place')} · OpenStreetMap</button>
            <datalist id="moroccan-cities">
              {moroccanCities.map((c) => <option key={c} value={c} />)}
            </datalist>
            {(busy || sugg.length > 0) && (
              <div style={{
                position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 20,
                background: 'var(--card,#1e293b)', border: '1px solid var(--border,#334155)',
                borderRadius: 10, boxShadow: '0 10px 28px rgba(0,0,0,.35)', overflow: 'hidden',
              }}>
                {busy && <div style={{ padding: '9px 12px', fontSize: 12, color: 'var(--muted,#94a3b8)' }}>{t('common.loading')}</div>}
                {sugg.map((s) => (
                  <button
                    key={s.place_id}
                    type="button"
                    onClick={() => pickSuggestion(s)}
                    style={{
                      display: 'block', width: '100%', textAlign: 'start', cursor: 'pointer',
                      padding: '9px 12px', fontSize: 12.5, border: 'none',
                      background: 'transparent', color: 'var(--text,#cbd5e1)', fontFamily: 'inherit',
                      borderBottom: '1px solid var(--border,#334155)',
                    }}
                  >
                    📍 {s.display_name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      }
      case 'datetime':
        return <input type="datetime-local" style={inputStyle} value={val ?? ''} onChange={(e) => set(f.name, e.target.value)} />
      case 'number':
        return <input type="number" step="any" style={inputStyle} value={val ?? ''} onChange={(e) => set(f.name, e.target.value)} />
      default:
        return <input style={inputStyle} value={val ?? ''} onChange={(e) => set(f.name, e.target.value)} />
    }
  }

  return (
    <div>
      <TitleBand icon={Icon} title={title} subtitle={subtitle}>
        <button className="data-refresh" disabled={loading} onClick={()=>{setLoading(true);setRefreshToken(v=>v+1)}} title={w('Actualiser les données','تحديث البيانات','Refresh data')}><RefreshCw size={15}/>{updated?.toLocaleTimeString(document.documentElement.lang,{hour:'2-digit',minute:'2-digit'})||w('Actualiser','تحديث','Refresh')}</button>
        {canManage && (
          <button style={{ ...btnPrimary, display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={openCreate}>
            + {t('common.new')}
          </button>
        )}
      </TitleBand>
      {updated&&<RegisterInsights rows={shown} endpoint={endpoint}/> }

        <div className="module-tools">
          <input type="search" style={inputStyle} value={term} onChange={e=>setTerm(e.target.value)} placeholder={w('Rechercher dans la liste…','البحث في القائمة…','Search this list…')}/>
          {filters.map((fl) => (
            <select key={fl.name} style={{ ...inputStyle, width: 'auto', borderRadius: 999, padding: '7px 16px', fontSize: 13 }} value={filterValues[fl.name] ?? ''}
              onChange={(e) => {
                setLoading(true)
                stamp(null); setRows([]); setFilterValues((v) => ({ ...v, [fl.name]: e.target.value }))
              }}>
              <option value="">{tr(fl.label)} : {t('common.all')}</option>
              {(fl.options || []).map((o) => <option key={o.value} value={o.value}>{optLabel(o)}</option>)}
            </select>
          ))}
          {(term||Object.values(filterValues).some(Boolean))&&<button className="clear-filters" onClick={()=>{setTerm('');if(Object.values(filterValues).some(Boolean)){stamp(null);setRows([]);setLoading(true);setFilterValues({})}}}><FilterX size={15}/>{w('Réinitialiser','إعادة الضبط','Reset')}</button>}
          <span style={{ alignSelf: 'center', fontSize: 13, color: 'var(--muted,#6b7280)' }}>
            {shown.length} {t('common.results')}
          </span>
        </div>

      {error && <p role="alert" style={{ color: '#e77c68' }}>{error} {updated && w('Dernière liste disponible affichée.', 'تظهر آخر لائحة متاحة.', 'Showing the last available list.')}</p>}
      {!updated && loading && <Spinner />}
      {updated && (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <DataTable
            columns={columns}
            rows={shown}
            onView={detailFields ? setViewing : undefined}
            onEdit={canManage ? openEdit : undefined}
            onDelete={canManage ? remove : undefined}
            empty={`${title} — ${t('common.empty_item')}`}
          />
        </Card>
      )}

      {editing !== null && (
        <Modal title={editing.id ? t('common.edit') : t('common.new')} onClose={() => setEditing(null)} wide>
          {formError && <p style={{ color: '#d65353', fontSize: 13 }}>{formError}</p>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12 }}>
            {fields.filter((f) => f.type !== 'multi').map((f) => (
              <Field key={f.name} label={f.label}>
                {renderField(f)}
              </Field>
            ))}
          </div>
          {fields.filter((f) => f.type === 'multi').map((f) => (
            <Field key={f.name} label={f.label}>
              {renderField(f)}
            </Field>
          ))}
          <div style={{ display: 'flex', gap: 8, marginTop: 20, justifyContent: 'flex-end' }}>
            <button style={btnGhost} onClick={() => setEditing(null)}>{t('common.cancel')}</button>
            <button style={btnPrimary} onClick={save} disabled={saving}>{saving ? t('common.saving') : t('common.save')}</button>
          </div>
        </Modal>
      )}

      {viewing && detailFields && (
        <Modal title={`${t('common.details')} — ${viewing.title || viewing.name || viewing.username || '#' + viewing.id}`} onClose={() => setViewing(null)} wide>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: '14px 20px' }}>
            {detailFields.map((f) => (
              <div key={f.name} style={{
                background: 'rgba(148,163,184,.06)', border: '1px solid var(--border,#334155)',
                borderRadius: 10, padding: '10px 14px',
              }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px', color: 'var(--muted,#94a3b8)', marginBottom: 5 }}>
                  {tr(f.label)}
                </div>
                <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-h,#f1f5f9)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {f.render ? f.render(viewing) : displayValue(f, viewing)}
                </div>
              </div>
            ))}
          </div>
        </Modal>
      )}

    </div>
  )
}
