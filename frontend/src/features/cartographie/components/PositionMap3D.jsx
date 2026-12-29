import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as ml from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerURL from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { Crosshair, Map as MapIcon, RotateCcw, RotateCw, Trash2, Undo2 } from 'lucide-react'
import LeafletPosition from './LeafletPosition.jsx'
import { toast } from '#shared/utils/toastStore.js'
import { BORNES, contour, MAROC, regions, teinter, ZOOM_MIN, voile } from '../utils/cadre.js'
import { montrerPlan, plan } from '../layers/plan.js'
import { voisinage } from '../layers/voisinage.js'
import { approche, emprise, INCLINAISON, ZOOM_MAX, ZOOM_PRES, ZOOM_VISIBLE } from '../utils/echelle.js'
import { createElementsLayer } from '../layers/elements3d.js'
import { MODELES, pourCarte } from '../utils/modeles.js'
import { contenu, entree } from '../utils/contenu.js'
import { disposer } from '../utils/formes.js'
import Palette from './Palette.jsx'
import { zoneCroisee } from '../utils/zones.js'
import { ajouter, decaler, MAX_POIGNEES, MAX_POINTS, milieu, tracer } from '../utils/zones.js'
import '../styles/elements.css'

ml.setWorkerUrl(workerURL)

const ESRI = 'https://services.arcgisonline.com/ArcGIS/rest/services/'
const MAX_ELEMENTS = 50 // même limite que le serveur
const ZOOM_ZONE = 14 // vue d'un quartier, pour tracer la zone
const ZOOM_FORME = 19.5 // une forme entière
const AUCUN = []
const round = (n) => Number(n.toFixed(7))
const point = (lngLat) => ({ lat: round(lngLat.lat), lng: round(lngLat.wrap().lng) })
const tuiles = (nom, attribution) => ({ type: 'raster', tiles: [`${ESRI}${nom}/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 18, attribution })
// Mêmes fonds que la carte principale : plan ou satellite, limites des 12 régions, puis les noms à partir du zoom 8.
const STYLE = {
  version: 8,
  sprite: plan.sprite,
  glyphs: plan.glyphs,
  sources: {
    satellite: tuiles('World_Imagery', 'Esri · Maxar · Earthstar Geographics'),
    noms: tuiles('Reference/World_Boundaries_and_Places'),
    voisins: voile.source,
    voisinage: voisinage.source,
    ...plan.sources,
  },
  layers: [
    { id: 'satellite', type: 'raster', source: 'satellite', layout: { visibility: 'none' } },
    { id: 'noms', type: 'raster', source: 'noms', minzoom: 8, layout: { visibility: 'none' } },
    ...plan.layers,
    ...voile.layers,
    { ...voisinage.layer, layout: { visibility: 'none' } },
    regions,
    ...contour,
  ],
}
const pres = ({ lat, lng }) => ({ center: [lng, lat], zoom: ZOOM_PRES, pitch: INCLINAISON })

// Contour fermé dès trois points ; avant, une simple ligne.
const contourZone = (points) =>
  points.length < 2
    ? { type: 'FeatureCollection', features: [] }
    : { type: 'Feature', properties: {}, geometry: points.length < 3 ? { type: 'LineString', coordinates: points } : { type: 'Polygon', coordinates: [[...points, points[0]]] } }

// Support de la barre d'un élément : ses clics et ses touches ne doivent pas atteindre la carte.
function creerBarre() {
  const barre = document.createElement('div')
  barre.className = 'el-barre'
  for (const type of ['click', 'dblclick', 'mousedown', 'touchstart', 'keypress']) barre.addEventListener(type, (e) => e.stopPropagation())
  return barre
}
// Rang du dernier point cliqué encore présent : il a pu être placé entre deux autres.
const dernierClic = (zone, clics) => {
  const p = clics.findLast((k) => zone.some((q) => q[0] === k[0] && q[1] === k[1]))
  return p ? zone.findIndex((q) => q[0] === p[0] && q[1] === p[1]) : zone.length - 1
}
const cadrer = (points) => points.reduce((b, p) => b.extend(p), new ml.LngLatBounds(points[0], points[0]))

// Carte d'une mission : sa position (épingle), sa zone [[lng, lat], …] et ses éléments 3D { modele, latitude, longitude, orientation }.
// Avec `onPick`, `onElements` et `onZone`, un clic place la position, l'élément choisi dans la palette ou un point de la zone.
export default function PositionMap3D(props) {
  const { position, label, elements, onPick, onElements, zone = AUCUN, onZone, palette } = props
  const cadre = useRef(null)
  const hote = useRef(null)
  const derniers = useRef(null)
  const clics = useRef([]) // points de la zone dans l'ordre des clics
  const depart = useRef({ position, elements, zone })
  const [carte, setCarte] = useState(null)
  const [panne, setPanne] = useState(false)
  const [loin, setLoin] = useState(true)
  const [satellite, setSatellite] = useState(false)
  const [outil, setOutil] = useState(null)
  const [nouvelle, setNouvelle] = useState(false) // zone polygonale choisie, premier point attendu
  const [forme, setForme] = useState(null) // dernière forme posée, à retirer d'un clic tant que rien n'a changé
  const [choisi, setChoisi] = useState(null) // élément dont la barre est ouverte
  const [barre] = useState(creerBarre)
  const zones3d = useRef([])
  const foyer = useRef(null) // bouton de la barre à garder actif quand les éléments sont recréés
  const modifiable = Boolean(onPick)
  const { lat, lng } = position || {}
  const liste = useMemo(() => contenu(palette), [palette])
  const poses = useMemo(() => pourCarte(elements), [elements])

  const changer = (i, champs) => onElements(elements.map((e, j) => (j === i ? { ...e, ...champs } : e)))
  const placer = ({ modele, points, agent, grade = null, vehicule = null, nom }, ou) => {
    if (!carte) return
    const { map } = carte
    if (map.getZoom() < ZOOM_VISIBLE && !points) {
      // Trop loin pour être précis : on s'approche d'abord.
      const zoom = approche(map.getZoom())
      map.easeTo({ center: [ou.lng, ou.lat], zoom, pitch: zoom < ZOOM_VISIBLE ? map.getPitch() : INCLINAISON, duration: 900 })
      return
    }
    const lieux = points ? disposer(points, ou, map.getBearing()).map((p) => ({ lat: round(p.lat), lng: round(p.lng) })) : [ou]
    if (elements.length + lieux.length > MAX_ELEMENTS) return toast(`${MAX_ELEMENTS} éléments 3D au maximum.`, { tone: 'error' })
    const suite = [...elements, ...lieux.map(({ lat: latitude, lng: longitude }) => ({ modele, grade, vehicule, nom: agent || nom, latitude, longitude, orientation: 0 }))]
    onElements(suite)
    setChoisi(null)
    setForme(points ? { nom, avant: elements, suite } : null)
    if (!position) onPick(ou)
    // Une forme se pose dès le premier clic, même de loin : on s'approche pour la voir.
    if (map.getZoom() < ZOOM_VISIBLE) map.flyTo({ center: [ou.lng, ou.lat], zoom: ZOOM_FORME, pitch: INCLINAISON, duration: 1200 })
  }
  // Trop loin pour délimiter un secteur : on s'approche d'abord.
  const approcherZone = (ou) => {
    if (!carte) return true
    const { map } = carte
    if (map.getZoom() >= ZOOM_ZONE - 4) return false
    map.easeTo({ center: [ou.lng, ou.lat], zoom: approche(map.getZoom()), duration: 900 })
    return true
  }
  const poserZone = (points) => {
    onZone(points)
    if (!position && points.length > 2) onPick(milieu(points)) // mission encore sans position
  }
  // Distance en pixels entre un point de la zone et l'endroit cliqué.
  const ecart = (p, pixel) => carte.map.project(p).dist(pixel)
  const ajouterPoint = (ou, pixel) => {
    if (!carte || carte.map.isMoving()) return // la carte se place encore : le point tomberait à côté
    if (approcherZone(ou)) return
    // L'outil vient d'être choisi : la nouvelle zone remplace l'ancienne.
    if (nouvelle) {
      setNouvelle(false)
      clics.current = [[ou.lng, ou.lat]]
      return poserZone([[ou.lng, ou.lat]])
    }
    if (zone.length > 2 && ecart(zone[0], pixel) < 14) return setOutil(null)
    if (zone.some((p) => ecart(p, pixel) < 6)) return // second clic au même endroit
    if (zone.length >= MAX_POINTS) return toast(`${MAX_POINTS} points au maximum pour la zone.`, { tone: 'error' })
    clics.current.push([ou.lng, ou.lat])
    poserZone(ajouter(zone, [ou.lng, ou.lat]))
  }
  useEffect(() => {
    derniers.current = { onPick, outil, placer, changer, ajouterPoint, approcherZone, poserZone, onZone, zone, choisi }
  })

  useEffect(() => {
    const { position: p, elements: [premier] = [], zone: tracee } = depart.current
    let map
    try {
      map = new ml.Map({
        container: hote.current,
        style: STYLE,
        ...(!p && !premier && { bounds: MAROC, fitBoundsOptions: { padding: 24 } }),
        ...(p && { center: [p.lng, p.lat], zoom: 12 }),
        ...(tracee.length > 2 && { center: undefined, zoom: undefined, bounds: cadrer(tracee), fitBoundsOptions: { padding: 70, maxZoom: 16 } }),
        ...(premier && { bounds: undefined }),
        ...(premier && pres({ lat: premier.latitude, lng: premier.longitude })),
        minZoom: ZOOM_MIN,
        maxZoom: ZOOM_MAX,
        maxBounds: BORNES,
        maxPitch: 80,
        attributionControl: { compact: true },
        renderWorldCopies: false,
        scrollZoom: modifiable,
        canvasContextAttributes: { antialias: true },
      })
    } catch {
      queueMicrotask(() => setPanne(true)) // sans WebGL : carte 2D
      return
    }
    map.addControl(new ml.NavigationControl({ visualizePitch: true }), 'top-right')
    map.addControl(new ml.FullscreenControl({ container: cadre.current }), 'top-right')
    if (modifiable) map.getCanvas().style.cursor = 'crosshair'
    const distance = () => setLoin(map.getZoom() < ZOOM_VISIBLE)
    distance()
    map.on('zoom', distance)
    map.on('click', (e) => {
      const { onPick: choisir, outil: choix, placer: poser } = derniers.current
      if (choix?.zone === 'polygone') derniers.current.ajouterPoint(point(e.lngLat), e.point)
      else if (choix?.zone) derniers.current.approcherZone(point(e.lngLat))
      else if (choix) poser(choix, point(e.lngLat))
      else if (derniers.current.choisi !== null) setChoisi(null) // un clic à côté referme la barre, sans déplacer la mission
      else choisir?.(point(e.lngLat))
    })
    // Cercle, rectangle et tracé libre : dessinés en glissant, sans déplacer la carte.
    const dessiner = (e) => {
      const { outil: choix } = derniers.current
      if (!choix?.zone || choix.zone === 'polygone' || e.points?.length > 1 || (e.originalEvent.button ?? 0) !== 0) return
      if (map.getZoom() < ZOOM_ZONE - 4) return // le clic approche d'abord la carte
      e.preventDefault()
      const source = map.getSource('zone')
      const depuis = e.point
      const chemin = [point(e.lngLat)].map(({ lat: y, lng: x }) => [x, y])
      let grand = false
      const suivre = (m) => {
        const ou = point(m.lngLat)
        chemin.push([ou.lng, ou.lat])
        grand ||= m.point.dist(depuis) > 8
        source.setData(contourZone(tracer(choix.zone, chemin)))
      }
      const finir = () => {
        map.off('mousemove', suivre)
        map.off('touchmove', suivre)
        for (const fin of ['mouseup', 'touchend', 'touchcancel']) window.removeEventListener(fin, finir)
        const points = grand ? tracer(choix.zone, chemin) : []
        if (points.length > 2) derniers.current.poserZone(points)
        else source.setData(contourZone(derniers.current.zone))
      }
      map.on('mousemove', suivre)
      map.on('touchmove', suivre)
      for (const fin of ['mouseup', 'touchend', 'touchcancel']) window.addEventListener(fin, finir)
    }
    map.on('mousedown', dessiner)
    map.on('touchstart', dessiner)
    // Sans attendre les images : les outils servent même avec une connexion lente.
    map.once('style.load', () => {
      map.addSource('zone', { type: 'geojson', data: contourZone([]) })
      map.addLayer({ id: 'zone-fond', type: 'fill', source: 'zone', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#3fae77', 'fill-opacity': 0.35 } })
      map.addSource('zone-suite', { type: 'geojson', data: contourZone([]) })
      map.addLayer({ id: 'zone-suite', type: 'line', source: 'zone-suite', paint: { 'line-color': '#1f5a3d', 'line-width': 2, 'line-dasharray': [2, 1.5] } })
      map.addLayer({ id: 'zone-trait', type: 'line', source: 'zone', paint: { 'line-color': '#3fae77', 'line-width': 2.5 } })
      const couche = createElementsLayer()
      map.addLayer(couche)
      setCarte({ map, couche })
    })
    return () => {
      setCarte(null)
      map.remove()
    }
  }, [modifiable])

  // Fond de carte : plan ou satellite.
  useEffect(() => {
    if (!carte) return
    for (const id of ['satellite', 'noms', 'voisinage']) carte.map.setLayoutProperty(id, 'visibility', satellite ? 'visible' : 'none')
    montrerPlan(carte.map, !satellite)
    teinter(carte.map, !satellite)
  }, [carte, satellite])

  // Position de la mission.
  useEffect(() => {
    if (!carte || lat === undefined || !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return
    const { map } = carte
    const epingle = new ml.Marker({ color: '#1f5a3d' }).setLngLat([lng, lat]).addTo(map)
    if (label) epingle.getElement().title = label
    // S'approche si la position a été choisie de loin ou saisie hors de la vue.
    if (map.getZoom() < 10 || !map.getBounds().contains([lng, lat])) map.easeTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 12), duration: 700 })
    return () => epingle.remove()
  }, [carte, lat, lng, label])

  // Élément choisi, même avant la fin du chargement : si la position est connue, on y va directement.
  useEffect(() => {
    if (!carte || !outil) return
    if (outil.zone) {
      const { map } = carte
      const centre = zone.length ? cadrer(zone).getCenter() : position
      // De trop loin ou de trop près, on ne voit pas le secteur à entourer.
      if (centre && (map.getZoom() < ZOOM_ZONE - 1 || map.getZoom() > ZOOM_VISIBLE)) map.flyTo({ center: [centre.lng, centre.lat], zoom: ZOOM_ZONE, pitch: 0, duration: 700 })
    } else if (position && !outil.points && carte.map.getZoom() < ZOOM_VISIBLE) carte.map.flyTo({ ...pres(position), duration: 1500 })
  }, [carte, outil]) // eslint-disable-line react-hooks/exhaustive-deps

  // Zone polygonale en cours : le trait suit la souris, et le double-clic ne zoome plus.
  const trace = outil?.zone === 'polygone'
  useEffect(() => {
    if (!carte || !trace) return
    const { map } = carte
    map.doubleClickZoom.disable()
    return () => map.doubleClickZoom.enable()
  }, [carte, trace])
  useEffect(() => {
    if (!carte || !trace || nouvelle || !zone.length) return
    const { map } = carte
    const source = map.getSource('zone-suite')
    const suivre = (e) => source.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [zone[dernierClic(zone, clics.current)], e.lngLat.toArray()] } })
    const effacer = () => source.setData(contourZone([]))
    map.on('mousemove', suivre)
    map.on('mouseout', effacer)
    return () => {
      map.off('mousemove', suivre)
      map.off('mouseout', effacer)
      if (map.style) effacer()
    }
  }, [carte, trace, nouvelle, zone])

  // Zone tracée : un point se glisse pour l'ajuster.
  useEffect(() => {
    if (!carte) return
    const { map } = carte
    const source = map.getSource('zone')
    source.setData(contourZone(zone))
    if (!modifiable) return
    const poignee = (p, titre, classe = '') => {
      const element = document.createElement('div')
      element.className = 'zone-point' + classe
      element.title = titre
      if (!trace) element.addEventListener('click', (c) => c.stopPropagation())
      return new ml.Marker({ element, draggable: true }).setLngLat(p).addTo(map)
    }
    const suivre = (repere, modifiee) => {
      repere.on('drag', () => source.setData(contourZone(modifiee(point(repere.getLngLat())))))
      const depuis = repere.getLngLat()
      repere.on('dragend', () => {
        const suite = modifiee(point(repere.getLngLat()))
        if (!zoneCroisee(suite)) return derniers.current.onZone(suite)
        repere.setLngLat(depuis)
        source.setData(contourZone(zone))
        toast('Les côtés de la zone se croiseraient : le point reprend sa place.', { tone: 'error' })
      })
      return repere
    }
    const centre = zone.length > MAX_POIGNEES && milieu(zone)
    const points = centre
      ? [suivre(poignee([centre.lng, centre.lat], 'Zone : glisser pour la déplacer', ' zone-centre'), (ou) => decaler(zone, ou.lng - centre.lng, ou.lat - centre.lat))]
      : zone.map((p, i) => suivre(trace && !i && zone.length > 2 ? poignee(p, 'Cliquer pour fermer la zone', ' zone-debut') : poignee(p, `Point ${i + 1} de la zone : glisser pour déplacer`), (ou) => zone.map((q, j) => (j === i ? [ou.lng, ou.lat] : q))))
    return () => points.forEach((r) => r.remove())
  }, [carte, zone, modifiable, trace])

  // Éléments 3D, chacun sous une zone invisible à sa taille pour le glisser.
  useEffect(() => {
    if (!carte) return
    carte.couche.setElements(poses)
    if (!modifiable) return
    const poignees = poses.map((e, i) => {
      const element = document.createElement('div')
      element.className = 'el-zone'
      element.title = `${e.nom} ${i + 1} : cliquer pour modifier, glisser pour déplacer`
      element.setAttribute('role', 'group')
      element.setAttribute('aria-label', element.title)
      element.tabIndex = 0
      element.addEventListener('click', (c) => {
        c.stopPropagation()
        setChoisi(i)
      })
      element.addEventListener('keydown', (k) => {
        if (k.key === 'Escape') setChoisi(null)
        else if (k.key === 'Enter' && k.target === element) setChoisi(i)
      })
      const poignee = new ml.Marker({ element, draggable: true, anchor: 'bottom' }).setLngLat([e.lng, e.lat]).addTo(carte.map)
      poignee.on('drag', () => carte.couche.deplacer(e.id, point(poignee.getLngLat())))
      poignee.on('dragend', () => {
        const ou = point(poignee.getLngLat())
        derniers.current.changer(i, { latitude: ou.lat, longitude: ou.lng })
      })
      return poignee
    })
    zones3d.current = poignees.map((p) => p.getElement())
    const { map } = carte
    const ajuster = () =>
      poignees.forEach((p, i) => {
        const { modele, lat: latitude } = poses[i]
        const [largeur, hauteur] = emprise(MODELES[modele], latitude, map.getZoom(), map.getPitch())
        Object.assign(p.getElement().style, { width: `${Math.max(24, largeur)}px`, height: `${Math.max(24, hauteur)}px` })
        // Le point au sol est au centre du modèle vu de dessus.
        p.setOffset([0, (hauteur * Math.cos((map.getPitch() * Math.PI) / 180)) / 2])
      })
    ajuster()
    map.on('move', ajuster)
    return () => {
      map.off('move', ajuster)
      foyer.current = barre.contains(document.activeElement) ? document.activeElement : null
      poignees.forEach((p) => p.remove())
    }
  }, [carte, poses, modifiable, barre])

  // Barre de l'élément choisi, au-dessus de sa tête : elle le suit quand il bouge.
  useEffect(() => {
    const element = zones3d.current[choisi]
    if (!carte || !element) return
    element.append(barre)
    element.classList.add('el-choisi')
    foyer.current?.focus({ preventScroll: true })
    foyer.current = null
    return () => {
      barre.remove()
      element.classList.remove('el-choisi')
    }
  }, [carte, poses, choisi, barre])
  // À l'ouverture, la carte se décale si la barre sort du cadre ou passe sous la palette.
  useEffect(() => {
    if (!carte || choisi === null) return
    const b = barre.getBoundingClientRect()
    const c = hote.current.getBoundingClientRect()
    const p = cadre.current.querySelector('.el-palette')?.getBoundingClientRect()
    const gauche = p && b.top < p.bottom && c.width > 700 ? p.right : c.left
    const x = Math.min(0, b.left - gauche - 8) || Math.max(0, b.right - c.right + 56)
    const y = Math.min(0, b.top - c.top - 8)
    if (b.width && (x || y)) carte.map.panBy([x, y], { duration: 300 })
  }, [carte, choisi, barre])

  if (panne) return <LeafletPosition {...props} />
  const nom = (e, i) => `${e.nom} ${i + 1}`
  const choisir = (e) => {
    setChoisi(null)
    setNouvelle(e.zone === 'polygone' && zone.length > 2)
    setOutil(outil?.cle === e.cle ? null : e)
  }
  const retirer = (suite) => {
    setChoisi(null)
    onElements(suite)
  }
  const e = poses[choisi]
  return (
    <div ref={cadre} className={'position-3d' + (loin ? ' el-loin' : poses.length ? ' el-pres' : '') + (outil?.zone ? ' el-trace' : '')}>
      <div
        ref={hote}
        className="position-3d-carte"
        role="region"
        aria-label={label || 'Carte de la mission'}
        onDragOver={(e) => e.dataTransfer.types.includes('text/x-element') && e.preventDefault()}
        onDrop={(e) => {
          const choix = entree(liste, e.dataTransfer.getData('text/x-element'))
          if (!carte || !choix) return
          e.preventDefault()
          const box = hote.current.getBoundingClientRect()
          placer(choix, point(carte.map.unproject([e.clientX - box.left, e.clientY - box.top])))
        }}
      />
      <button type="button" className="el-fond" title="Changer le fond de carte" onClick={() => setSatellite(!satellite)}>
        <MapIcon size={14} /> {satellite ? 'Plan' : 'Satellite'}
      </button>
      {modifiable && <Palette palette={liste} outil={outil?.cle} onChoisir={choisir} zones={Boolean(onZone)} />}
      {outil && (
        <div className="el-aide" role="status">
          {outil.zone === 'polygone'
            ? nouvelle || zone.length < 3
              ? `${outil.aide} (${nouvelle ? 0 : zone.length}/3 au minimum).`
              : 'Ajoutez des points, ou cliquez sur le premier point pour fermer la zone.'
            : outil.zone
              ? outil.aide
              : loin && !outil.points
                ? 'Cliquez sur le lieu pour vous en approcher.'
                : <>Cliquez à l’endroit où poser : <bdi>{outil.nom}</bdi>.</>}
        </div>
      )}
      {onZone && zone.length > 0 && (
        <ul className="el-liste" aria-label="Zone tracée">
          <li>
            Zone · {zone.length} point{zone.length > 1 && 's'}
            {zone.length <= MAX_POIGNEES && (
              <button type="button" aria-label="Retirer le dernier point de la zone" title="Retirer le dernier point" onClick={() => onZone(zone.toSpliced(dernierClic(zone, clics.current), 1))}>
                <Undo2 size={14} />
              </button>
            )}
            <button type="button" aria-label="Retirer la zone" title="Retirer la zone" onClick={() => onZone([])}>
              <Trash2 size={14} />
            </button>
          </li>
        </ul>
      )}
      {modifiable && e &&
        createPortal(
          <>
            <span>
              <bdi>{e.nom}</bdi> {choisi + 1}
            </span>
            <div>
              <button type="button" aria-label={`Tourner ${nom(e, choisi)} à gauche`} title="Tourner à gauche" onClick={() => changer(choisi, { orientation: (e.orientation + 315) % 360 })}>
                <RotateCcw size={16} />
              </button>
              <button type="button" aria-label={`Tourner ${nom(e, choisi)} à droite`} title="Tourner à droite" onClick={() => changer(choisi, { orientation: (e.orientation + 45) % 360 })}>
                <RotateCw size={16} />
              </button>
              {forme?.suite === elements && choisi >= forme.avant.length && (
                <button type="button" aria-label="Retirer toute la forme" title="Retirer toute la forme" onClick={() => retirer(forme.avant)}>
                  <Undo2 size={16} />
                </button>
              )}
              <button type="button" aria-label={`Retirer ${nom(e, choisi)}`} title="Retirer" onClick={() => retirer(elements.filter((_, j) => j !== choisi))}>
                <Trash2 size={16} />
              </button>
            </div>
          </>,
          barre,
        )}
      {modifiable && loin && poses.length > 0 && (
        <button type="button" className="el-voir" onClick={() => carte?.map.flyTo({ ...pres(poses.at(-1)), duration: 1200 })}>
          <Crosshair size={14} /> Voir les éléments 3D
        </button>
      )}
      {!modifiable && poses.length > 0 && (
        <ul className="el-liste" aria-label="Éléments 3D posés">
          {poses.map((e, i) => (
            <li key={e.id}>
              <bdi>{e.nom}</bdi> {i + 1}
              <button type="button" aria-label={`Voir ${nom(e, i)}`} title="Voir de près" onClick={() => carte?.map.flyTo({ ...pres(e), duration: 1200 })}>
                <Crosshair size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
