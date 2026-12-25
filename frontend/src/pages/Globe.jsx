import { nationalQuakes } from '../national'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Globe2,
  Layers,
  Search,
  X,
  Compass,
  MapPinned,
  MapPin,
  Map as MapIcon,
  Maximize,
  Minimize,
  Plus,
  Minus,
  Ruler,
  Rotate3d,
  SlidersHorizontal,
  LocateFixed,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Building2,
} from 'lucide-react'
import quakesUrl from '../world/data/quakes.json?url'
import placesUrl from '../world/data/places.json?url'
import { useWords } from '../insights'
import { useLang } from '../i18n'
import { moroccanPlaces } from '../places'
import names from '../assets/region_labels.json'
import WorldMap from '../world/WorldMap'
import { GOOGLE_KEY } from '../world/useGoogleBase'
import { Seismic } from '../world/Insight'
import { listMissions, missionPosition, statusLabel, MISSION_TYPES } from '../missions/services/missionsService'
import { POINTS_OF_INTEREST } from '../world/data/publicPlaces'
import { useDebouncedValue } from '../missions/hooks/useDebouncedValue'
import { NO_FILTER, faCategory, filterFaPois } from '../world/fa/faPoi'
import { useAuth } from '../auth'
import PoiForm from '../world/fa/PoiForm'
import { useFaPois } from '../world/fa/useFaPois'
import FaPanel, { FaCard } from '../world/fa/FaPanel'
import { pourCarte } from '../world/elements/modeles'
import { INCLINAISON, ZOOM_MAX, ZOOM_PRES } from '../world/elements/echelle'
import '../world/globe.css'
import '../world/globe-ops.css'

const arabicRegions = [
  'طنجة تطوان الحسيمة',
  'الشرق',
  'فاس مكناس',
  'الرباط سلا القنيطرة',
  'بني ملال خنيفرة',
  'الدار البيضاء سطات',
  'مراكش آسفي',
  'درعة تافيلالت',
  'سوس ماسة',
  'كلميم واد نون',
  'العيون الساقية الحمراء',
  'الداخلة وادي الذهب',
]
const normalize = (s) =>
  s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim()
const initial = {
  regions: false,
  admin: false,
  hydro: false,
  terrain: false,
  lines: false,
  quakes: false,
}
// USGS earthquakes (M4.5+, 7 days); falls back to the bundled copy offline
function useQuakes() {
  const [quake, load] = useState(null)
  useEffect(() => {
    const controller = new AbortController(),
      signal = controller.signal
    const set = (value) => {
      if (!signal.aborted) load(value)
    }
    function events() {
      if (document.hidden) return
      fetch(
        'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson',
        {
          signal: AbortSignal.any([signal, AbortSignal.timeout(16000)]),
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        },
      )
        .then((r) => r.json())
        .then((d) => {
          if (!d.features || !d.metadata) throw Error()
          set(nationalQuakes(d))
        })
        .catch(() => {
          if (!signal.aborted)
            fetch(quakesUrl, { signal })
              .then((r) => r.json())
              .then((d) =>
                set((v) => ({ ...(v || nationalQuakes(d)), archive: true })),
              )
              .catch(() => {})
        })
    }
    events()
    const id = setInterval(events, 900000)
    return () => {
      controller.abort()
      clearInterval(id)
    }
  }, [])
  return quake
}
function Finder({ places, visit, lang }) {
  const w = useWords(),
    [q, text] = useState(''),
    [remote, result] = useState(null)
  const key = normalize(q)
  const local = key
    ? places
        .filter((p) => p.query.includes(key))
        .sort(
          (a, b) =>
            Number(b.query.startsWith(key)) - Number(a.query.startsWith(key)) ||
            a.name.length - b.name.length,
        )
        .slice(0, 6)
    : []
  useEffect(() => {
    if (key.length < 3) return
    const c = new AbortController()
    const timer = setTimeout(() => {
      fetch(
        'https://geocoding-api.open-meteo.com/v1/search?' +
          new URLSearchParams({ name: key, count: 6, language: lang }),
        {
          signal: c.signal,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        },
      )
        .then((r) => r.json())
        .then((d) =>
          result({
            key,
            rows: (d.results || []).map((v) => ({
              name: v.name,
              lat: v.latitude,
              lng: v.longitude,
              detail: [v.admin1, v.country].filter(Boolean).join(' · '),
              kind: 'city',
            })),
          }),
        )
        .catch(() => {
          if (!c.signal.aborted) result({ key, rows: [], error: true })
        })
    }, 550)
    return () => {
      clearTimeout(timer)
      c.abort()
    }
  }, [key, lang])
  const list = [...local, ...(remote?.key === key ? remote.rows : [])]
  function choose(p) {
    if (p) {
      text('')
      visit(p, true)
    }
  }
  return (
    <div className="eg-find">
      <Search />
      <input
        type="search"
        aria-label={w('Rechercher', 'بحث', 'Search')}
        placeholder={w(
          'Pays, ville ou commune…',
          'دولة أو مدينة أو جماعة…',
          'Country, city or commune…',
        )}
        value={q}
        onChange={(e) => text(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') choose(list[0])
          if (e.key === 'Escape') text('')
        }}
      />
      {key && (
        <section>
          {list.map((p, i) => (
            <button key={i} onClick={() => choose(p)}>
              {p.name}
              <small>{p.detail || p.kind}</small>
            </button>
          ))}
          <small>
            GeoNames · Open-Meteo{' '}
            {remote?.key === key && remote.error
              ? ' · offline'
              : !list.length
                ? ' · …'
                : ''}
          </small>
        </section>
      )}
    </div>
  )
}
// Calques de fond et d'analyse conservés (panneau « Calques »).
const LAYER_TEXT = {
  regions: '12 régions',
  admin: 'Provinces et communes',
  hydro: 'Fleuves, vallées et barrages',
  terrain: 'Relief ombré',
  lines: 'Courbes · 250 m',
  quakes: 'Séismes · 7 jours',
}
const BASES = [
  ...(GOOGLE_KEY ? [['google', 'Google']] : []),
  ['satellite', 'Satellite'],
  ['topo', 'Relief'],
  ['dark', 'Nuit'],
]
const JUMPS = [
  ['Afrique', 17, 2],
  ['Europe', 15, 51],
  ['Asie', 91, 40],
  ['Océanie', 147, -24],
  ['Amérique N.', -101, 44],
  ['Amérique S.', -59, -17],
  ['Antarctique', 0, -82],
]
// Rayon indicatif (km) des zones de surveillance selon le type de mission.
const ZONE_RADIUS = { surveillance_frontaliere: 22, protection_site: 6, patrouille_rurale: 14 }
const ACTIVE = ['en_cours', 'suspendue']
// Une mission est sur la carte dès son enregistrement, jusqu'à sa clôture ou son annulation.
const OUVERTES = ['planifiee', 'en_attente_validation', 'validee', ...ACTIVE]

function circle({ lat, lng }, km, steps = 48) {
  const dLat = km / 110.574,
    dLng = km / (111.32 * Math.cos((lat * Math.PI) / 180))
  const ring = Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * 2 * Math.PI
    return [lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]
  })
  return { type: 'Polygon', coordinates: [ring] }
}
function distanceKm(points) {
  let d = 0
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    const r = Math.PI / 180,
      x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2
    d += 12742 * Math.asin(Math.sqrt(x))
  }
  return d
}
const shortTitle = (t) => t.split(' — ')[0]
const typeShort = (v) => MISSION_TYPES.find((o) => o.value === v)?.short || v

// Petite fenêtre déroulante fermée au clic extérieur / Échap.
function usePopover() {
  const [open, setOpen] = useState('')
  const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => !box.current?.contains(e.target) && setOpen('')
    const esc = (e) => e.key === 'Escape' && setOpen('')
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  return [open, setOpen, box]
}

export default function Globe() {
  const { lang } = useLang()
  const navigate = useNavigate()
  const quake = useQuakes()
  const [raw, cache] = useState([]),
    [base, background] = useState(GOOGLE_KEY ? 'google' : 'satellite'),
    [layers, set] = useState(initial),
    [panel, show] = useState(''),
    [full, expand] = useState(false)
  const [pin, select] = useState(null),
    [view, observe] = useState([30.427, -9.598, 11, 0, 0]),
    [fly, camera] = useState(null),
    [selected, event] = useState(null)
  // Suivi opérationnel des missions (données du module « Gestion des missions »).
  const [missions, setMissions] = useState([])
  const [missionsError, setMissionsError] = useState('')
  const [show3d, setShow3d] = useState(false)
  const [visible, setVisible] = useState({ missions: true, zones: true, poi: false, fa: true, elements: true })
  const [term, setTerm] = useState('')
  const query = useDebouncedValue(term, 250)
  const [types, setTypes] = useState([])
  const [withSuspended, setWithSuspended] = useState(true)
  const [focus, setFocus] = useState(null)
  const [tool, setTool] = useState('')
  const [measure, setMeasure] = useState([])
  const [marks, setMarks] = useState([])
  const isAdmin = useAuth().user?.profile?.role === 'admin'
  const { pois: faPois, archives: faArchives, error: faError, setArchives: setFaArchives, reload: reloadFa } = useFaPois()
  const [faEditing, setFaEditing] = useState(null)
  const [faFilter, setFaFilter] = useState(NO_FILTER)
  const [faOpen, setFaOpen] = useState(null)
  const [menu, setMenu, menuBox] = usePopover()
  const listRef = useRef(null)

  useEffect(() => {
    listMissions().then(setMissions, (e) => setMissionsError(e.message))
  }, [])
  useEffect(() => {
    fetch(placesUrl)
      .then((r) => r.json())
      .then(cache)
      .catch(() => {})
  }, [])
  const places = useMemo(() => {
    const rows = raw.map(([lng, lat, kind, fr, ar, en, detail, rank]) => ({
      lat,
      lng,
      kind,
      name: { fr, ar, en }[lang] || fr || en,
      detail,
      rank,
      query: normalize([fr, ar, en].join(' ')),
    }))
    return [
      ...names.map((p, i) => ({
        ...p,
        kind: 'region',
        name: lang === 'ar' ? arabicRegions[i] : p.name,
        rank: 6,
        query: normalize(p.name + ' ' + arabicRegions[i]),
      })),
      ...moroccanPlaces.map((p) => ({
        ...p,
        kind: 'city',
        rank: 5,
        query: normalize(p.name),
      })),
      ...rows,
    ]
      .filter((p) => p.name)
      .sort((a, b) => a.rank - b.rank)
  }, [raw, lang])
  useEffect(() => {
    function esc(e) {
      if (e.key === 'Escape') {
        show('')
        expand(false)
        setTool('')
      }
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])

  // Mission sans coordonnées : repère au centre de sa commune, signalé comme approximatif.
  const communes = useMemo(() => {
    const index = new Map()
    for (const [lng, lat, kind, fr, , , code] of raw) if (kind === 'commune') index.set(code.slice(0, 6) + normalize(fr), { lat, lng, approximate: true })
    return index
  }, [raw])
  // Missions non closes (suspendues si demandé), filtrées par type et recherche.
  const active = useMemo(
    () =>
      missions
        .filter((m) => OUVERTES.includes(m.status) && (withSuspended || m.status !== 'suspendue'))
        .filter((m) => !types.length || types.includes(m.type))
        .map((m) => ({ ...m, pos: missionPosition(m) || communes.get(m.province + normalize(m.commune)) || null })),
    [missions, types, withSuspended, communes],
  )
  const listed = useMemo(() => {
    const q = normalize(query)
    return q ? active.filter((m) => normalize([m.reference, m.title, m.unit, m.location].join(' ')).includes(q)) : active
  }, [active, query])
  // Les compteurs ne portent que sur les missions réellement engagées.
  const engagees = active.filter((m) => ACTIVE.includes(m.status))
  const stats = {
    missions: engagees.length,
    units: new Set(engagees.map((m) => m.unit)).size,
    staff: engagees.reduce((n, m) => n + (Number(m.staff) || 0), 0),
  }
  const activeTypes = [...new Set(missions.filter((m) => OUVERTES.includes(m.status)).map((m) => m.type))]

  const faShown = useMemo(() => filterFaPois(faPois, faFilter), [faPois, faFilter])
  const faSelected = visible.fa && !faArchives ? faShown.find((p) => p.id === faOpen && p.lat !== null) : null

  // Éléments 3D des missions affichées, visibles quand on s'approche.
  const modeles3d = useMemo(() => (visible.elements && visible.missions ? listed.flatMap((m) => pourCarte(m.elements, `${m.id}-`)) : []), [visible.elements, visible.missions, listed])

  const markers = useMemo(() => {
    const list = []
    if (visible.missions)
      listed.forEach(
        (m) =>
          m.pos &&
          list.push({ id: 'm' + m.id, kind: 'mission', modele: visible.elements && m.elements.length > 0, lat: m.pos.lat, lng: m.pos.lng, label: `${m.reference} • ${typeShort(m.type)}`, title: m.title + (m.pos.approximate ? ' (position approximative : commune)' : ''), active: focus === m.id, mission: m }),
      )
    if (visible.poi) POINTS_OF_INTEREST.forEach((p, i) => list.push({ id: 'p' + i, kind: 'poi', lat: p.lat, lng: p.lng, label: p.name, title: `${p.kind} · ${p.name}` }))
    // Un site archivé n'apparaît que dans la liste du panneau.
    if (visible.fa && !faArchives)
      faShown.forEach((p) => p.lat !== null && list.push({ id: 'fa' + p.id, kind: 'fa-' + p.categorie, lat: p.lat, lng: p.lng, label: p.nom, title: `${faCategory(p.categorie).label} · ${p.nom}`, color: faCategory(p.categorie).color, fa: p.id }))
    marks.forEach((k, i) => list.push({ ...k, kind: 'custom', label: `Repère ${i + 1}`, title: 'Repère — cliquer pour le retirer' }))
    return list
  }, [visible, listed, focus, marks, faShown, faArchives])
  const zones = useMemo(
    () => ({
      type: 'FeatureCollection',
      features: visible.zones ? listed.filter((m) => ACTIVE.includes(m.status) && m.pos && ZONE_RADIUS[m.type]).map((m) => ({ type: 'Feature', properties: {}, geometry: circle(m.pos, ZONE_RADIUS[m.type]) })) : [],
    }),
    [visible.zones, listed],
  )

  function visit(p, move = false) {
    select(p)
    if (['commune', 'province'].includes(p.kind)) set((s) => ({ ...s, admin: true }))
    if (move)
      camera({
        center: [p.lng, p.lat],
        zoom: p.kind === 'country' ? 4 : ['province', 'region'].includes(p.kind) ? 6 : 10,
      })
  }
  function reset(morocco) {
    select(null)
    show('')
    camera({
      center: morocco ? [-8.5, 29] : [0, 18],
      zoom: morocco ? (innerWidth < 650 ? 3.65 : 4.4) : Math.max(0, Math.log2((document.querySelector('.earth')?.clientWidth || innerWidth) / 512)),
      bearing: 0,
    })
    set((s) => ({ ...s, terrain: false }))
  }
  function flip(k) {
    set((s) => ({ ...s, [k]: !s[k] }))
    if (k === 'terrain' && !layers.terrain && view[2] < 4) camera({ center: [-7.93, 31.08], zoom: 8 })
    if (['lines', 'admin'].includes(k) && !layers[k] && view[2] < 6) camera({ center: [-7.99, 31.63], zoom: 8 })
    if (k === 'quakes' && !layers.quakes) show('events')
  }
  function focusMission(m) {
    setFocus(m.id)
    const [premier] = visible.elements ? m.elements : []
    if (premier) {
      // Mission avec éléments 3D : vue rapprochée, inclinée pour les voir de face.
      setShow3d(true)
      camera({ center: [premier.longitude, premier.latitude], zoom: ZOOM_PRES, pitch: INCLINAISON })
    } else if (m.pos) camera({ center: [m.pos.lng, m.pos.lat], zoom: Math.max(view[2], 9) })
    queueMicrotask(() => listRef.current?.querySelector(`[data-id="${m.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }
  function fitMissions() {
    const pts = listed.filter((m) => m.pos).map((m) => m.pos)
    if (!pts.length) return reset(true)
    const lats = pts.map((p) => p.lat),
      lngs = pts.map((p) => p.lng)
    const span = Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lngs) - Math.min(...lngs), 0.5)
    camera({
      center: [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2],
      zoom: Math.min(9, Math.max(3.5, Math.log2(360 / span) - 0.6)),
    })
  }
  const pickTool = (name) => {
    setTool(tool === name ? '' : name)
    if (name === 'measure' && tool !== 'measure') setMeasure([])
  }
  // Clic carte réservé à l'outil actif (true = consommé).
  const onPick = (p) => {
    if (tool === 'measure') {
      setMeasure((m) => [...m, p])
      return true
    }
    if (tool === 'marker') {
      setMarks((m) => [...m, { id: 'c' + Date.now(), lat: p.lat, lng: p.lng }])
      return true
    }
    return false
  }
  // Site FA : le repère est placé sous le centre pour dégager la popup de la barre d'outils.
  const openFa = ({ lat, lng, fa }, zoom) => {
    setFaOpen(fa)
    camera({ center: [lng, lat], zoom, offset: [0, 130] })
  }
  const onMarker = (k) => {
    if (k.kind === 'mission') focusMission(k.mission)
    else if (k.kind === 'custom') setMarks((m) => m.filter((x) => x.id !== k.id))
    else if (k.fa) openFa(k, view[2])
    else camera({ center: [k.lng, k.lat], zoom: Math.max(view[2], 10) })
  }
  const zoomBy = (d) => camera({ zoom: Math.min(ZOOM_MAX, Math.max(0, view[2] + d)), duration: 420 })
  const toggleType = (t) => setTypes((list) => (list.includes(t) ? list.filter((x) => x !== t) : [...list, t]))
  const km = distanceKm(measure)

  return (
    <div className={'earth gm' + (full ? ' eg-full' : '') + (tool ? ' gm-picking' : '')}>
      <WorldMap
        {...{ places, base, layers, fly, visit, pin, markers, zones, measure, onPick, onMarker }}
        tilt={show3d}
        popup={
          faSelected && { ...faSelected, content: <FaCard poi={faSelected} onEdit={isAdmin ? setFaEditing : undefined} onChanged={reloadFa} /> }
        }
        onPopupClose={() => setFaOpen(null)}
        elements={modeles3d}
        onBaseError={() => background('satellite')}
        onView={observe}
        quakes={quake}
        showQuake={(q) => {
          event(q)
          show('events')
        }}
      />

      <aside className="gm-side" aria-label="Suivi cartographique">
        <header>
          <h2>Suivi Cartographique</h2>
          <p>
            Missions ({active.length}), dont {stats.missions} en cours
          </p>
        </header>
        <label className="gm-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Rechercher une mission, unité..." aria-label="Rechercher une mission ou une unité" />
        </label>
        <dl className="gm-stats">
          <div>
            <dt>Missions Actives</dt>
            <dd>{stats.missions}</dd>
          </div>
          <div>
            <dt>Unités déployées</dt>
            <dd>{stats.units}</dd>
          </div>
          <div>
            <dt>Effectifs</dt>
            <dd>{stats.staff}</dd>
          </div>
        </dl>
        <ul className="gm-list" ref={listRef}>
          {listed.length === 0 && <li className="gm-empty">{missionsError || 'Aucune mission ne correspond.'}</li>}
          {listed.map((m) => (
            <li key={m.id} data-id={m.id}>
              <button type="button" className={'gm-card' + (focus === m.id ? ' is-active' : '')} onClick={() => focusMission(m)}>
                <b>
                  {m.reference} • {shortTitle(m.title)}
                </b>
                <span className="gm-loc">
                  <MapPin size={13} aria-hidden="true" />
                  {m.location}
                </span>
                <span className="gm-row">
                  <em className={'gm-badge gm-' + m.status}>
                    <CircleDot size={11} aria-hidden="true" />
                    {statusLabel(m.status)}
                  </em>
                  <small>{m.staff} agents</small>
                </span>
              </button>
              {focus === m.id && (
                <button type="button" className="gm-open" onClick={() => navigate(`/missions/${m.id}`)}>
                  Voir la fiche <ChevronRight size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
        <fieldset className="gm-layers">
          <legend className="sr-only">Affichage sur la carte</legend>
          {[
            ['missions', 'Missions'],
            ['zones', 'Zones de surveillance'],
            ['poi', "Points d'intérêt (POI)"],
            ['fa', 'Sites des Forces Auxiliaires'],
            ['elements', 'Éléments 3D'],
          ].map(([k, label]) => (
            <label key={k}>
              <input type="checkbox" checked={visible[k]} onChange={() => setVisible((v) => ({ ...v, [k]: !v[k] }))} />
              {label}
            </label>
          ))}
        </fieldset>
      </aside>

      <div className="gm-head" ref={menuBox}>
        <div className="gm-top">
          <Finder places={places} visit={visit} lang={lang} />
          <button type="button" className="gm-home" title="Retour au Maroc" onClick={() => reset(true)}>
            <MapPinned size={16} /> Maroc
          </button>
          <button type="button" className="gm-ico" title="Vue monde" aria-label="Vue monde" onClick={() => reset(false)}>
            <Globe2 size={17} />
          </button>
          <button type="button" className="gm-ico" title="Calques" aria-label="Calques" aria-pressed={panel === 'layers'} onClick={() => show(panel === 'layers' ? '' : 'layers')}>
            <Layers size={17} />
          </button>
          <button type="button" className="gm-ico" title="Plein écran" aria-label="Plein écran" onClick={() => expand(!full)}>
            {full ? <Minimize size={17} /> : <Maximize size={17} />}
          </button>
        </div>
        <div className="gm-tools">
          <div className="gm-drop">
            <button type="button" className="gm-chip" aria-expanded={menu === 'base'} onClick={() => setMenu(menu === 'base' ? '' : 'base')}>
              <MapIcon size={15} /> {BASES.find(([k]) => k === base)[1]} <ChevronDown size={14} />
            </button>
            {menu === 'base' && (
              <div className="gm-menu" role="menu">
                {BASES.map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="menuitemradio"
                    aria-checked={base === k}
                    onClick={() => {
                      background(k)
                      setMenu('')
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="gm-chip" aria-pressed={tool === 'measure'} onClick={() => pickTool('measure')}>
            <Ruler size={15} /> Mesurer
          </button>
          <button type="button" className="gm-chip" aria-pressed={tool === 'marker'} onClick={() => pickTool('marker')}>
            <MapPin size={15} /> Marqueur
          </button>
          <button type="button" className="gm-chip" aria-pressed={show3d} onClick={() => setShow3d(!show3d)}>
            <Rotate3d size={15} /> 3D
          </button>
          <button type="button" className="gm-chip" title="Sites des Forces Auxiliaires" aria-pressed={panel === 'fa'} onClick={() => show(panel === 'fa' ? '' : 'fa')}>
            <Building2 size={15} /> Sites FA
          </button>
          <div className="gm-drop">
            <button type="button" className="gm-chip" aria-expanded={menu === 'filters'} aria-pressed={types.length > 0 || !withSuspended} onClick={() => setMenu(menu === 'filters' ? '' : 'filters')}>
              <SlidersHorizontal size={15} /> Filtres
            </button>
            {menu === 'filters' && (
              <div className="gm-menu gm-filters">
                <b>Types de mission</b>
                {activeTypes.map((t) => (
                  <label key={t}>
                    <input type="checkbox" checked={types.includes(t)} onChange={() => toggleType(t)} />
                    {MISSION_TYPES.find((o) => o.value === t)?.label || t}
                  </label>
                ))}
                <label className="gm-sep">
                  <input type="checkbox" checked={withSuspended} onChange={() => setWithSuspended(!withSuspended)} />
                  Inclure les missions suspendues
                </label>
                <button
                  type="button"
                  className="gm-link"
                  disabled={!types.length && withSuspended}
                  onClick={() => {
                    setTypes([])
                    setWithSuspended(true)
                  }}
                >
                  Réinitialiser
                </button>
              </div>
            )}
          </div>
        </div>
        {tool && (
          <div className="gm-hint" role="status">
            {tool === 'measure'
              ? measure.length < 2
                ? 'Cliquez sur la carte pour placer les points à mesurer.'
                : `Distance : ${km.toLocaleString('fr-FR', { maximumFractionDigits: km < 10 ? 2 : 1 })} km`
              : 'Cliquez sur la carte pour poser un repère (clic sur un repère pour le retirer).'}
            {tool === 'measure' && measure.length > 0 && (
              <button type="button" onClick={() => setMeasure([])}>
                Effacer
              </button>
            )}
            <button type="button" onClick={() => setTool('')}>
              Terminer
            </button>
          </div>
        )}
      </div>

      <div className="gm-ctrl">
        <div>
          <button type="button" title="Zoom avant" aria-label="Zoom avant" onClick={() => zoomBy(1)}>
            <Plus size={18} />
          </button>
          <button type="button" title="Zoom arrière" aria-label="Zoom arrière" onClick={() => zoomBy(-1)}>
            <Minus size={18} />
          </button>
          <button type="button" className="gm-txt" title="Vue 3D" aria-pressed={show3d} onClick={() => setShow3d(!show3d)}>
            3D
          </button>
          <button type="button" title="Recentrer sur les missions" aria-label="Recentrer sur les missions" onClick={fitMissions}>
            <LocateFixed size={18} />
          </button>
        </div>
        <div>
          <button type="button" title="Calques" aria-label="Calques" aria-pressed={panel === 'layers'} onClick={() => show(panel === 'layers' ? '' : 'layers')}>
            <Layers size={18} />
          </button>
          <button type="button" title="Mesurer" aria-label="Mesurer" aria-pressed={tool === 'measure'} onClick={() => pickTool('measure')}>
            <Ruler size={18} />
          </button>
          <button type="button" title="Plein écran" aria-label="Plein écran" onClick={() => expand(!full)}>
            {full ? <Minimize size={18} /> : <Maximize size={18} />}
          </button>
        </div>
      </div>


      <div className="gm-compass">
        <button type="button" title="Nord en haut" aria-label="Nord en haut" onClick={() => camera({ bearing: 0, duration: 500 })}>
          N
        </button>
        <button type="button" title="Vue à plat" aria-label="Vue à plat" onClick={() => (show3d ? setShow3d(false) : camera({ bearing: 0, duration: 500 }))}>
          <Compass size={18} style={{ transform: `rotate(${-(view[4] || 0)}deg)` }} />
        </button>
      </div>

      {panel && (
        <aside className={'eg-panel gm-panel' + (panel === 'fa' ? ' gm-panel-fa' : '')}>
          <div className="eg-head">
            <b>{{ events: 'Maroc · NASA EONET · USGS', fa: 'Sites des Forces Auxiliaires' }[panel] || 'Calques'}</b>
            <button type="button" aria-label="Fermer" onClick={() => show('')}>
              <X />
            </button>
          </div>
          {panel === 'layers' && (
            <>
              <div className="eg-switch">
                {BASES.map(([k, label]) => (
                  <button key={k} type="button" aria-pressed={base === k} onClick={() => background(k)}>
                    {label}
                  </button>
                ))}
              </div>
              {Object.keys(LAYER_TEXT).map((k) => (
                <label key={k}>
                  {LAYER_TEXT[k]}
                  <input type="checkbox" checked={layers[k]} onChange={() => flip(k)} />
                </label>
              ))}
              <div className="eg-jumps">
                {JUMPS.map(([name, lng, lat]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      camera({ center: [lng, lat], zoom: 2.35, bearing: 0 })
                      show('')
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </>
          )}
          {panel === 'fa' && (
            <FaPanel
              pois={faPois}
              shown={faShown}
              filter={faFilter}
              setFilter={setFaFilter}
              enabled={visible.fa}
              view={view}
              setEnabled={(fa) => setVisible((v) => ({ ...v, fa }))}
              admin={isAdmin}
              error={faError}
              archives={faArchives}
              setArchives={(on) => {
                setFaOpen(null)
                setFaFilter(NO_FILTER)
                setFaArchives(on)
              }}
              onEdit={setFaEditing}
              onChanged={reloadFa}
              onSelect={(p) => {
                setVisible((v) => ({ ...v, fa: true }))
                openFa({ ...p, fa: p.id }, Math.max(view[2], 14))
              }}
            />
          )}
          {panel === 'events' && (
            <Seismic
              feed={quake}
              selected={selected}
              focus={(f) => {
                event(f.properties)
                camera({ center: f.geometry.coordinates.slice(0, 2), zoom: 5 })
              }}
            />
          )}
        </aside>
      )}
      {faEditing && <PoiForm key={faEditing.pk || 'new'} pk={faEditing.pk} onSaved={reloadFa} onClose={() => setFaEditing(null)} />}
    </div>
  )
}
