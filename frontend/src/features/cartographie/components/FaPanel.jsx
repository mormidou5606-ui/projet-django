import { useState } from 'react'
import { Archive, ArchiveRestore, Download, ExternalLink, MapPin, Pencil, Plus, Search, Upload } from 'lucide-react'
import { toast } from '#shared/utils/toastStore.js'
import { archivePoi, exportPois, restorePoi } from '../services/poiService.js'
import PoiImport from './PoiImport.jsx'
import { FA_CATEGORIES, FA_STATUS, NO_FILTER, faCategory, faProvinces, faRegions } from '../utils/faPoi.js'

const none = 'Non renseignée'
const FORMATS = [
  ['xlsx', 'Excel'],
  ['csv', 'CSV'],
  ['geojson', 'GeoJSON'],
]

// Fiche d'un site : popup de la carte, ou liste pour un site sans position.
// Avec `onEdit` (administrateur), elle propose la modification et l'archivage.
export function FaCard({ poi, archived, onEdit, onChanged }) {
  const [busy, setBusy] = useState(false)
  const toggle = async () => {
    if (!archived && !window.confirm(`Archiver « ${poi.nom} » ? Le site disparaîtra de la carte, sans être supprimé.`)) return
    setBusy(true)
    try {
      await (archived ? restorePoi(poi.pk) : archivePoi(poi.pk))
      toast(archived ? 'Site restauré.' : 'Site archivé.')
      onChanged()
    } catch (e) {
      toast(e.message, { tone: 'error' })
      setBusy(false)
    }
  }
  return (
    <article className="fa-card">
      <h3>{poi.nom}</h3>
      <p className="fa-tags">
        <span style={{ '--fa': faCategory(poi.categorie).color }}>{faCategory(poi.categorie).label}</span>
        <em className={'fa-status fa-' + poi.statut}>{FA_STATUS[poi.statut]}</em>
      </p>
      <dl>
        <dt>Région</dt>
        <dd>{poi.region || none}</dd>
        <dt>Province</dt>
        <dd>{poi.province || none}</dd>
        <dt>Commune</dt>
        <dd>{poi.commune || none}</dd>
        <dt>Latitude</dt>
        <dd>{poi.lat ?? 'À confirmer'}</dd>
        <dt>Longitude</dt>
        <dd>{poi.lng ?? 'À confirmer'}</dd>
        <dt>Source</dt>
        <dd>
          {poi.source_url ? (
            <a href={poi.source_url} target="_blank" rel="noreferrer">
              {poi.source}
            </a>
          ) : (
            poi.source
          )}
        </dd>
      </dl>
      {poi.description && <p>{poi.description}</p>}
      {onEdit && poi.pk && (
        <p className="fa-card-actions">
          {!archived && (
            <button type="button" className="gm-chip" onClick={() => onEdit(poi)}>
              <Pencil size={13} /> Modifier
            </button>
          )}
          <button type="button" className="gm-chip" disabled={busy} onClick={toggle}>
            {archived ? <ArchiveRestore size={13} /> : <Archive size={13} />} {archived ? 'Restaurer' : 'Archiver'}
          </button>
        </p>
      )}
    </article>
  )
}

export default function FaPanel({ pois, shown, filter, setFilter, enabled, setEnabled, view, onSelect, admin, error, archives, setArchives, onEdit, onChanged }) {
  const [importing, setImporting] = useState(false)
  const [exporting, setExporting] = useState('')
  const [open, setOpen] = useState(null)
  const update = (patch) => setFilter({ ...filter, ...patch })
  const toggle = (value) => update({ categories: filter.categories.includes(value) ? filter.categories.filter((c) => c !== value) : [...filter.categories, value] })
  const filtered = filter.term || filter.categories.length || filter.region || filter.province

  async function save(format) {
    setExporting(format)
    try {
      await exportPois(filter, archives, format)
      toast('Export terminé.')
    } catch (e) {
      toast(e.message, { tone: 'error' })
    }
    setExporting('')
  }

  return (
    <div className="fa-panel">
      <label>
        Afficher la couche FA
        <input type="checkbox" checked={enabled} onChange={() => setEnabled(!enabled)} />
      </label>
      <div className="gm-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" value={filter.term} onChange={(e) => update({ term: e.target.value })} placeholder="Rechercher un site..." aria-label="Rechercher un site par nom ou description" />
      </div>
      <fieldset>
        <legend>Catégories</legend>
        {FA_CATEGORIES.map((c) => (
          <label key={c.value}>
            <input type="checkbox" checked={filter.categories.includes(c.value)} onChange={() => toggle(c.value)} />
            <i style={{ '--fa': c.color }} aria-hidden="true" />
            <span>{c.label}</span>
            <small>{pois.filter((p) => p.categorie === c.value).length}</small>
          </label>
        ))}
      </fieldset>
      <div className="fa-selects">
        <select aria-label="Région" value={filter.region} onChange={(e) => update({ region: e.target.value, province: '' })}>
          <option value="">Toutes les régions</option>
          {faRegions(pois).map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <select aria-label="Province" value={filter.province} onChange={(e) => update({ province: e.target.value })}>
          <option value="">Toutes les provinces</option>
          {faProvinces(pois, filter.region).map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </div>
      {error && (
        <p className="fa-message" role="alert">
          Base de données : {error}
        </p>
      )}
      {admin && (
        <label>
          Sites archivés
          <input type="checkbox" checked={archives} onChange={() => setArchives(!archives)} />
        </label>
      )}
      <p className="fa-count" role="status">
        {shown.length} site(s) sur {pois.length}
        {filtered ? (
          <button type="button" className="gm-link" onClick={() => setFilter(NO_FILTER)}>
            Réinitialiser
          </button>
        ) : null}
      </p>
      <ul>
        {shown.length === 0 && <li className="gm-empty">Aucun site ne correspond.</li>}
        {shown.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              aria-expanded={p.lat === null || archives ? open === p.id : undefined}
              onClick={() => (p.lat === null || archives ? setOpen(open === p.id ? null : p.id) : onSelect(p))}
            >
              <i style={{ '--fa': faCategory(p.categorie).color }} aria-hidden="true" />
              <span>
                {p.nom}
                <small>
                  <MapPin size={11} aria-hidden="true" /> {p.lat === null ? 'Position à confirmer' : [p.commune, p.region].filter(Boolean).join(' · ') || 'Localisé'}
                </small>
              </span>
            </button>
            {open === p.id && (p.lat === null || archives) && <FaCard poi={p} archived={archives} onEdit={admin ? onEdit : undefined} onChanged={onChanged} />}
          </li>
        ))}
      </ul>
      {admin && (
        <div className="fa-io">
          <button type="button" className="gm-chip" onClick={() => onEdit({})}>
            <Plus size={15} /> Ajouter
          </button>
          <button type="button" className="gm-chip" onClick={() => setImporting(true)}>
            <Upload size={15} /> Importer
          </button>
        </div>
      )}
      <div className="fa-io fa-export" role="group" aria-label={`Exporter ${shown.length} site(s)`}>
        {FORMATS.map(([format, label]) => (
          <button key={format} type="button" className="gm-chip" title={`Exporter ${shown.length} site(s)`} disabled={!shown.length || Boolean(exporting) || Boolean(error)} onClick={() => save(format)}>
            <Download size={14} /> {label}
          </button>
        ))}
      </div>
      {importing && <PoiImport onDone={onChanged} onClose={() => setImporting(false)} />}
      <a className="gm-chip fa-google" href={`https://www.google.com/maps/search/Forces+Auxiliaires/@${view[0].toFixed(5)},${view[1].toFixed(5)},${Math.max(3, Math.round(view[2] + 1))}z`} target="_blank" rel="noreferrer">
        <ExternalLink size={15} /> Voir cette zone sur Google Maps
      </a>
    </div>
  )
}
