import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useLang } from '#shared/i18n/i18n.jsx'
import WorldMap from '../components/WorldMap.jsx'
import { Seismic } from '../components/Seismic.jsx'
import { STATUS_COLORS } from '#features/missions/services/missionsService.js'
import { NO_FILTER, filterFaPois } from '../utils/faPoi.js'
import { useAuth } from '#shared/auth/AuthProvider.jsx'
import PoiForm from '../components/PoiForm.jsx'
import { useFaPois } from '../hooks/useFaPois.js'
import { useQuakes } from '../hooks/useQuakes.js'
import { usePlaces } from '../hooks/usePlaces.js'
import { useMissionsCarte } from '../hooks/useMissionsCarte.js'
import FaPanel, { FaCard } from '../components/FaPanel.jsx'
import UniteCard from '../components/UniteCard.jsx'
import MissionsPanel from '../components/MissionsPanel.jsx'
import MapToolbar from '../components/MapToolbar.jsx'
import MapControls from '../components/MapControls.jsx'
import LayersPanel from '../components/LayersPanel.jsx'
import { CALQUES } from '../data/calques.js'
import { liaisons, unitesResponsables } from '../utils/unites.js'
import { useTeams } from '#features/structures/hooks/useTeams.js'
import { pourCarte } from '../utils/modeles.js'
import { reperes, zonesMissions } from '../utils/calquesMissions.js'
import { marges, vueEnsemble, vueUnite } from '../utils/camera.js'
import { ZOOM_MIN } from '../utils/cadre.js'
import { INCLINAISON, ZOOM_MAX, ZOOM_PRES } from '../utils/echelle.js'
import '../styles/globe.css'
import '../styles/globe-ops.css'

export default function CartographiePage() {
  const { lang } = useLang()
  const quake = useQuakes()
  const [base, background] = useState('plan'),
    [layers, set] = useState(CALQUES),
    [panel, show] = useState(''),
    [full, expand] = useState(false)
  const [pin, select] = useState(null),
    [view, observe] = useState([28.6, -9, 5, 0, 0]),
    [fly, camera] = useState(null),
    [selected, event] = useState(null)
  const { places, communes } = usePlaces(lang)
  const suivi = useMissionsCarte(communes)
  const { listed } = suivi
  const [show3d, setShow3d] = useState(false)
  const [visible, setVisible] = useState({ missions: true, zones: true, poi: false, fa: true, elements: true })
  const [focus, setFocus] = useState(null)
  const { teams, error: teamsError } = useTeams()
  const [tool, setTool] = useState('')
  const [measure, setMeasure] = useState([])
  const [marks, setMarks] = useState([])
  const isAdmin = useAuth().user?.profile?.role === 'admin'
  const { pois: faPois, archives: faArchives, error: faError, setArchives: setFaArchives, reload: reloadFa } = useFaPois()
  const [faEditing, setFaEditing] = useState(null)
  const [faFilter, setFaFilter] = useState(NO_FILTER)
  const [faOpen, setFaOpen] = useState(null)
  const listRef = useRef(null)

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

  // Mission choisie et son unité : une seule source, `focus`, pour le panneau et la carte.
  const unites = useMemo(() => unitesResponsables(listed, teams), [listed, teams])
  const chosen = visible.missions ? listed.find((m) => m.id === focus) : undefined
  const unite = chosen && unites.find((u) => u.id === chosen.unit_id)

  const faShown = useMemo(() => filterFaPois(faPois, faFilter), [faPois, faFilter])
  const faSelected = visible.fa && !faArchives ? faShown.find((p) => p.id === faOpen && p.lat !== null) : null

  // Éléments 3D des missions affichées, visibles quand on s'approche.
  const modeles3d = useMemo(() => (visible.elements && visible.missions ? listed.flatMap((m) => pourCarte(m.elements, `${m.id}-`)) : []), [visible.elements, visible.missions, listed])

  const markers = useMemo(() => reperes({ visible, listed, unites, unite, focus, marks, faShown, faArchives }), [visible, listed, unites, unite, focus, marks, faShown, faArchives])
  const zones = useMemo(() => zonesMissions(visible.zones ? listed : [], chosen), [visible.zones, listed, chosen])
  // Trait discontinu entre chaque unité et ses missions.
  const liens = useMemo(() => liaisons(visible.missions ? unites : [], STATUS_COLORS, chosen, visible.elements), [visible.missions, visible.elements, unites, chosen])

  function visit(p, move = false) {
    select(p)
    if (['commune', 'province'].includes(p.kind)) set((s) => ({ ...s, admin: true }))
    if (move)
      camera({
        center: [p.lng, p.lat],
        zoom: p.kind === 'country' ? 4 : ['province', 'region'].includes(p.kind) ? 6 : 10,
      })
  }
  function reset() {
    select(null)
    show('')
    camera({ maroc: true })
    set((s) => ({ ...s, terrain: false }))
  }
  function flip(k) {
    set((s) => ({ ...s, [k]: !s[k] }))
    if (k === 'terrain' && !layers.terrain && view[2] < 4) camera({ center: [-7.93, 31.08], zoom: 8 })
    if (['lines', 'admin'].includes(k) && !layers[k] && view[2] < 6) camera({ center: [-7.99, 31.63], zoom: 8 })
    if (k === 'quakes' && !layers.quakes) show('events')
  }
  // Choix d'une mission, depuis le panneau ou la carte : la carte se centre sur l'unité responsable.
  function selectMission(m) {
    setFocus(m.id)
    setFaOpen(null)
    setVisible((v) => ({ ...v, missions: true }))
    queueMicrotask(() => listRef.current?.querySelector(`[data-id="${m.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
    const responsable = unites.find((u) => u.id === m.unit_id)
    if (!responsable) return locateMission(m)
    camera(vueUnite(responsable, m))
  }
  function locateMission(m) {
    const [premier] = visible.elements ? m.elements : []
    if (premier) {
      // Mission avec éléments 3D : vue rapprochée, inclinée pour les voir de face.
      setShow3d(true)
      camera({ center: [premier.longitude, premier.latitude], zoom: ZOOM_PRES, pitch: INCLINAISON })
    } else if (m.pos) camera({ center: [m.pos.lng, m.pos.lat], zoom: Math.max(view[2], m.pos.approximate ? 9 : 14) })
  }
  function fitMissions() {
    const pts = listed.filter((m) => m.pos).map((m) => m.pos)
    if (!pts.length) return reset()
    camera(vueEnsemble(pts))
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
    setFocus(null)
    setFaOpen(fa)
    camera({ center: [lng, lat], zoom, offset: [0, 130] })
  }
  const onMarker = (k) => {
    if (k.kind === 'mission') selectMission(k.mission)
    else if (k.kind === 'unite') selectMission(k.unite.missions.find((m) => m.id === focus) || k.unite.missions[0])
    else if (k.kind === 'custom') setMarks((m) => m.filter((x) => x.id !== k.id))
    else if (k.fa) openFa(k, view[2])
    else camera({ center: [k.lng, k.lat], zoom: Math.max(view[2], 10) })
  }
  const zoomBy = (d) => camera({ zoom: Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, view[2] + d)), duration: 420 })
  const togglePanel = (name) => show(panel === name ? '' : name)
  const toggleFull = () => expand(!full)

  return (
    <div className={'earth gm' + (full ? ' eg-full' : '') + (tool ? ' gm-picking' : '')}>
      <WorldMap
        {...{ places, base, layers, fly, visit, pin, markers, zones, measure, onPick, onMarker }}
        liaisons={liens}
        marges={marges}
        tilt={show3d}
        popup={
          unite
            ? { id: 'u' + unite.id, lat: unite.lat, lng: unite.lng, content: <UniteCard unite={unite} mission={chosen} onSelect={selectMission} onLocate={chosen.pos && (() => locateMission(chosen))} /> }
            : faSelected && { ...faSelected, content: <FaCard poi={faSelected} onEdit={isAdmin ? setFaEditing : undefined} onChanged={reloadFa} /> }
        }
        onPopupClose={() => {
          setFaOpen(null)
          setFocus(null)
        }}
        elements={modeles3d}
        onBaseError={() => background('satellite')}
        onView={observe}
        quakes={quake}
        showQuake={(q) => {
          event(q)
          show('events')
        }}
      />

      <MissionsPanel
        {...{ listed, teamsError, focus, visible, listRef }}
        total={suivi.active.length}
        stats={suivi.stats}
        error={suivi.error}
        term={suivi.term}
        setTerm={suivi.setTerm}
        onSelect={selectMission}
        onToggle={(k) => setVisible((v) => ({ ...v, [k]: !v[k] }))}
      />
      <MapToolbar
        {...{ places, visit, lang, panel, togglePanel, full, toggleFull, base, tool, pickTool, measure, show3d, setShow3d }}
        filtres={suivi.filtres}
        setBase={background}
        onReset={reset}
        closeTool={() => setTool('')}
        clearMeasure={() => setMeasure([])}
      />
      <MapControls {...{ zoomBy, show3d, setShow3d, panel, togglePanel, tool, pickTool, full, toggleFull }} onFit={fitMissions} onNorth={() => camera({ bearing: 0, duration: 500 })} bearing={view[4]} />

      {panel && (
        <aside className={'eg-panel gm-panel' + (panel === 'fa' ? ' gm-panel-fa' : '')}>
          <div className="eg-head">
            <b>{{ events: 'Maroc · NASA EONET · USGS', fa: 'Sites des Forces Auxiliaires' }[panel] || 'Calques'}</b>
            <button type="button" aria-label="Fermer" onClick={() => show('')}>
              <X />
            </button>
          </div>
          {panel === 'layers' && <LayersPanel base={base} setBase={background} layers={layers} onToggle={flip} />}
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
