import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ClipboardList, Search, SlidersHorizontal, Plus, ChevronDown, Loader2 } from 'lucide-react'
import { TitleBand } from '#shared/components/TitleBand.jsx'
import { toast } from '#shared/utils/toastStore.js'
import { download } from '#shared/api/download.js'
import { useReferentials } from '../hooks/useReferentials.js'
import { ErrorState, ListSkeleton } from '../components/common.jsx'
import { useDebouncedValue } from '#shared/hooks/useDebouncedValue.js'
import { nowStamp } from '../utils/format.js'
import ExportMenu from '../components/ExportMenu.jsx'
import MissionKpis from '../components/MissionKpis.jsx'
import MissionFilters from '../components/MissionFilters.jsx'
import MissionsTable from '../components/MissionsTable.jsx'
import Pagination from '../components/Pagination.jsx'
import {
  MISSION_STATUSES,
  exportParams,
  listMissions,
  deleteMission,
  filterMissions,
  inGroup,
  missionStats,
} from '../services/missionsService.js'
import { can } from '../services/missionPermissions.js'
import '../styles/missions.css'

// Module « Gestion des missions » — Forces Auxiliaires.
// Liste : KPI, onglets par phase, recherche, filtres, tri, export et pagination.
const EMPTY = { term: '', type: '', status: '', unit: '', from: '', to: '' }
const statusRank = (v) => MISSION_STATUSES.findIndex((o) => o.value === v)
const SORT_VALUE = {
  staff: (m) => Number(m.staff) || 0,
  status: (m) => statusRank(m.status),
}
const sortValue = (m, key, typeLabel) => (key === 'type' ? typeLabel(m.type) : SORT_VALUE[key] ? SORT_VALUE[key](m) : String(m[key] ?? ''))

export default function MissionsPage() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [query, setQuery] = useState('')
  const term = useDebouncedValue(query, 250)
  const [filters, setFilters] = useState(EMPTY)
  const [group, setGroup] = useState('')
  const [advanced, setAdvanced] = useState(false)
  const [sort, setSort] = useState({ key: '', dir: 'asc' })
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const navigate = useNavigate()
  const location = useLocation()
  const created = location.state?.created
  const { refs, error: refsError, retry } = useReferentials()
  const rights = refs?.rights
  const types = useMemo(() => refs?.types || [], [refs])
  // Un type retiré de la saisie reste un filtre tant qu'une mission le porte.
  const typeChoices = useMemo(() => types.filter((o) => o.active || rows?.some((m) => m.type === o.value)), [types, rows])
  const typeLabel = useMemo(() => {
    const labels = new Map(types.map((o) => [o.value, o.short || o.label]))
    return (v) => labels.get(v) || v
  }, [types])

  // États : chargement (rows === null), erreur, vide (tableau) et succès (notices).
  const fetchRows = () => listMissions().then(setRows, (e) => setError(e.message || 'Chargement des missions impossible.'))
  const load = () => {
    setError('')
    fetchRows()
    if (refsError) retry()
  }
  useEffect(() => {
    fetchRows()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Retour du formulaire : confirmation en toast, puis état de navigation effacé.
  useEffect(() => {
    if (!created) return
    toast(`Mission enregistrée : ${created} · statut Planifiée`)
    navigate(location.pathname, { replace: true, state: null })
  }, [created]) // eslint-disable-line react-hooks/exhaustive-deps

  // Filtres communs (recherche, type, unité, période, statut détaillé), puis onglet de phase.
  // Recherche dynamique : le terme saisi n'est appliqué qu'après 250 ms sans frappe.
  const criteria = useMemo(() => ({ ...filters, term }), [filters, term])
  const filtered = useMemo(() => (rows ? filterMissions(rows, criteria) : []), [rows, criteria])
  const counts = useMemo(() => missionStats(filtered), [filtered])
  const stats = useMemo(() => missionStats(rows || []), [rows])
  const shown = useMemo(() => {
    const list = filtered.filter((m) => inGroup(m, group))
    if (!sort.key) return list
    const dir = sort.dir === 'asc' ? 1 : -1
    return [...list].sort((a, b) => {
      const x = sortValue(a, sort.key, typeLabel),
        y = sortValue(b, sort.key, typeLabel)
      return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'fr')) * dir
    })
  }, [filtered, group, sort, typeLabel])
  // Unités présentes dans la liste : l'utilisateur ne filtre que sur ce qu'il voit.
  const units = useMemo(
    () => [...new Map((rows || []).map((m) => [m.unit_id, m.unit]))].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    [rows],
  )
  const pages = Math.max(1, Math.ceil(shown.length / size))
  const current = Math.min(page, pages)
  const visible = shown.slice((current - 1) * size, current * size)
  const active = Object.values(criteria).some(Boolean)

  const changeFilters = (next) => {
    setFilters(next)
    setPage(1)
  }
  const changeGroup = (next) => {
    setGroup(next)
    setPage(1)
  }
  const toggleSort = (key) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))
  const remove = async (row) => {
    if (!window.confirm(`Supprimer « ${row.reference} — ${row.title} » ?`)) return
    setBusyId(row.id)
    try {
      await deleteMission(row.id)
      setRows(await listMissions())
      toast(`Mission ${row.reference} supprimée.`)
    } catch (e) {
      toast(e.message || 'Suppression impossible.', { tone: 'error' })
    } finally {
      setBusyId(null)
    }
  }
  // Fichier produit par le serveur, avec les filtres affichés : il ne contient que
  // les missions que l'utilisateur a le droit d'exporter.
  const exportFile = async (format) => {
    try {
      await download('/missions/export/', exportParams(criteria, group, format), `missions-${nowStamp().slice(0, 10)}.${format}`)
      toast('Export terminé.')
    } catch (e) {
      toast(e.message, { tone: 'error' })
    }
  }

  return (
    <div className="studio missions">
      <TitleBand icon={ClipboardList} title="Gestion des missions" subtitle="Forces Auxiliaires / Tableau de bord">
        <label className="mh-search">
          {query !== term ? <Loader2 size={16} className="mi-spin" aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
            aria-label="Rechercher une mission"
            placeholder="Rechercher..."
          />
        </label>
        <button type="button" className="mh-btn" aria-pressed={advanced} onClick={() => setAdvanced(!advanced)}>
          <SlidersHorizontal size={16} /> Filtres
        </button>
        {can(rights, 'export') && <ExportMenu disabled={!shown.length} onExport={exportFile} />}
        <button type="button" className="mh-btn mh-primary" disabled={!can(rights, 'create')} onClick={() => navigate('/missions/nouvelle')}>
          <Plus size={16} /> Nouvelle mission
        </button>
      </TitleBand>

      {(error || refsError) && <ErrorState message={error || refsError} onRetry={load} />}
      {!rows ? (
        !error && <ListSkeleton />
      ) : (
        <>
          <MissionKpis stats={stats} />
          {advanced && (
            <div className="mf-advanced">
              <label className="mf-select">
                <span>Statut détaillé :</span>
                <select value={filters.status} onChange={(e) => changeFilters({ ...filters, status: e.target.value })} aria-label="Statut détaillé">
                  <option value="">Tous</option>
                  {MISSION_STATUSES.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </label>
              <span>{shown.length} résultat(s)</span>
            </div>
          )}
          <MissionFilters
            value={filters}
            onChange={changeFilters}
            onReset={() => {
              setQuery('')
              changeFilters(EMPTY)
            }}
            group={group}
            onGroup={changeGroup}
            types={typeChoices}
            units={units}
            counts={counts}
            active={active}
          />
          <section className="mt-card">
            <MissionsTable
              rows={visible}
              busyId={busyId}
              typeLabel={typeLabel}
              sort={sort}
              onSort={toggleSort}
              onView={(r) => navigate(`/missions/${r.id}`)}
              onEdit={can(rights, 'edit') ? (r) => navigate(`/missions/${r.id}/modifier`) : undefined}
              onDelete={can(rights, 'delete') ? remove : undefined}
              empty={rows.length ? 'Aucune mission ne correspond aux critères.' : 'Aucune mission dans votre périmètre.'}
            />
            <Pagination
              page={current}
              pages={pages}
              total={shown.length}
              size={size}
              onPage={setPage}
              onSize={(s) => {
                setSize(s)
                setPage(1)
              }}
            />
          </section>
        </>
      )}
    </div>
  )
}
