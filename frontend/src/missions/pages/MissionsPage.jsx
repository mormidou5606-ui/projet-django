import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ClipboardList, Search, SlidersHorizontal, Download, Plus, ChevronDown, Loader2 } from 'lucide-react'
import { TitleBand } from '../../components/System'
import { toast } from '../../components/toastStore'
import { useMissionActor } from '../hooks/useMissionActor'
import { ErrorState, ListSkeleton } from '../components/common'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { downloadCsv, formatDate, nowStamp } from '../utils'
import MissionKpis from '../components/MissionKpis'
import MissionFilters from '../components/MissionFilters'
import MissionsTable from '../components/MissionsTable'
import Pagination from '../components/Pagination'
import {
  MISSION_TYPES,
  MISSION_STATUSES,
  listMissions,
  deleteMission,
  filterMissions,
  inGroup,
  missionStats,
  statusLabel,
} from '../services/missionsService'
import { can } from '../services/missionPermissions'
import '../missions.css'

// Module « Gestion des missions » — Forces Auxiliaires.
// Liste : KPI, onglets par phase, recherche, filtres, tri, export CSV et pagination (données fictives).
const EMPTY = { term: '', type: '', status: '', unit: '', from: '', to: '' }
const typeOf = (v) => MISSION_TYPES.find((o) => o.value === v)
const typeLabel = (v) => typeOf(v)?.short || typeOf(v)?.label || v
const statusRank = (v) => MISSION_STATUSES.findIndex((o) => o.value === v)
const SORT_VALUE = {
  type: (m) => typeLabel(m.type),
  staff: (m) => Number(m.staff) || 0,
  status: (m) => statusRank(m.status),
}
const sortValue = (m, key) => (SORT_VALUE[key] ? SORT_VALUE[key](m) : String(m[key] ?? ''))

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
  const actor = useMissionActor()
  const { role } = actor

  // États : chargement (rows === null), erreur, vide (tableau) et succès (notices).
  const fetchRows = () => listMissions().then(setRows, (e) => setError(e.message || 'Chargement des missions impossible.'))
  const load = () => {
    setError('')
    fetchRows()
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
      const x = sortValue(a, sort.key),
        y = sortValue(b, sort.key)
      return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'fr')) * dir
    })
  }, [filtered, group, sort])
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
      await deleteMission(row.id, actor)
      setRows(await listMissions())
      toast(`Mission ${row.reference} supprimée.`)
    } catch (e) {
      toast(e.message || 'Suppression impossible.', { tone: 'error' })
    } finally {
      setBusyId(null)
    }
  }
  const exportCsv = () =>
    downloadCsv(
      `missions-${nowStamp().slice(0, 10)}.csv`,
      [
        { label: 'Référence', value: (m) => m.reference },
        { label: 'Intitulé', value: (m) => m.title },
        { label: 'Type de mission', value: (m) => typeOf(m.type)?.label || m.type },
        { label: 'Unité concernée', value: (m) => m.unit },
        { label: 'Lieu', value: (m) => m.location },
        { label: 'Effectif', value: (m) => m.staff },
        { label: 'Début', value: (m) => formatDate(m.start_date) },
        { label: 'Fin', value: (m) => formatDate(m.end_date) },
        { label: 'Statut', value: (m) => statusLabel(m.status) },
      ],
      shown,
    )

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
        <button type="button" className="mh-btn" onClick={exportCsv} disabled={!shown.length}>
          <Download size={16} /> Export
        </button>
        <button type="button" className="mh-btn mh-primary" disabled={!can(role, 'create')} onClick={() => navigate('/missions/nouvelle')}>
          <Plus size={16} /> Nouvelle mission
        </button>
      </TitleBand>

      {error && <ErrorState message={error} onRetry={load} />}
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
              onEdit={can(role, 'edit') ? (r) => navigate(`/missions/${r.id}/modifier`) : undefined}
              onDelete={can(role, 'delete') ? remove : undefined}
              empty="Aucune mission ne correspond aux critères."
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
