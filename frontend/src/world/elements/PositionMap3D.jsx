import { useEffect, useMemo, useRef, useState } from 'react'
import * as ml from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerURL from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { Crosshair, RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import regions from '../../assets/morocco_regions.json'
import LeafletPosition from '../../components/LeafletPosition'
import { toast } from '../../components/toastStore'
import { approche, emprise, INCLINAISON, ZOOM_MAX, ZOOM_PRES, ZOOM_VISIBLE } from './echelle'
import { createElementsLayer } from './layer3d'
import { MODELES, pourCarte } from './modeles'
import './elements.css'

ml.setWorkerUrl(workerURL)

const ESRI = 'https://services.arcgisonline.com/ArcGIS/rest/services/'
const MOROCCO = [-8.5, 29.5]
const MAX_ELEMENTS = 50 // même limite que le serveur
const round = (n) => Number(n.toFixed(7))
const point = (lngLat) => ({ lat: round(lngLat.lat), lng: round(lngLat.wrap().lng) })
const tuiles = (nom, attribution) => ({ type: 'raster', tiles: [`${ESRI}${nom}/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 18, attribution })
// Même fond que la carte principale : satellite, limites des 12 régions, puis les noms à partir du zoom 8.
const STYLE = {
  version: 8,
  sources: {
    satellite: tuiles('World_Imagery', 'Esri · Maxar · Earthstar Geographics'),
    noms: tuiles('Reference/World_Boundaries_and_Places'),
    regions: { type: 'geojson', data: regions },
  },
  layers: [
    { id: 'satellite', type: 'raster', source: 'satellite' },
    { id: 'noms', type: 'raster', source: 'noms', minzoom: 8 },
    { id: 'regions', type: 'line', source: 'regions', paint: { 'line-color': '#73f8c6', 'line-width': 1.25 } },
  ],
}
const pres = ({ lat, lng }) => ({ center: [lng, lat], zoom: ZOOM_PRES, pitch: INCLINAISON })

// Carte d'une mission : sa position (épingle) et ses éléments 3D { modele, latitude, longitude, orientation }.
// Avec `onPick` et `onElements`, un clic place la position, ou l'élément choisi dans la palette.
export default function PositionMap3D(props) {
  const { position, label, elements, onPick, onElements } = props
  const cadre = useRef(null)
  const hote = useRef(null)
  const derniers = useRef(null)
  const depart = useRef({ position, elements })
  const [carte, setCarte] = useState(null)
  const [panne, setPanne] = useState(false)
  const [loin, setLoin] = useState(true)
  const [outil, setOutil] = useState('')
  const modifiable = Boolean(onPick)
  const { lat, lng } = position || {}
  const poses = useMemo(() => pourCarte(elements), [elements])

  const changer = (i, champs) => onElements(elements.map((e, j) => (j === i ? { ...e, ...champs } : e)))
  const placer = (modele, ou) => {
    const { map } = carte
    if (map.getZoom() < ZOOM_VISIBLE) {
      // Trop loin pour être précis : on s'approche d'abord.
      const zoom = approche(map.getZoom())
      map.easeTo({ center: [ou.lng, ou.lat], zoom, pitch: zoom < ZOOM_VISIBLE ? map.getPitch() : INCLINAISON, duration: 900 })
      return
    }
    if (elements.length >= MAX_ELEMENTS) return toast(`${MAX_ELEMENTS} éléments 3D au maximum.`, { tone: 'error' })
    onElements([...elements, { modele, latitude: ou.lat, longitude: ou.lng, orientation: 0 }])
    if (!position) onPick(ou)
  }
  useEffect(() => {
    derniers.current = { onPick, outil, placer, changer }
  })

  useEffect(() => {
    const { position: p, elements: [premier] = [] } = depart.current
    let map
    try {
      map = new ml.Map({
        container: hote.current,
        style: STYLE,
        center: MOROCCO,
        zoom: 4.5,
        ...(p && { center: [p.lng, p.lat], zoom: 12 }),
        ...(premier && pres({ lat: premier.latitude, lng: premier.longitude })),
        maxZoom: ZOOM_MAX,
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
      const { onPick: choisir, outil: modele, placer: poser } = derniers.current
      if (modele) poser(modele, point(e.lngLat))
      else choisir?.(point(e.lngLat))
    })
    map.on('load', () => {
      const couche = createElementsLayer()
      map.addLayer(couche)
      setCarte({ map, couche })
    })
    return () => {
      setCarte(null)
      map.remove()
    }
  }, [modifiable])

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

  // Éléments 3D, chacun sous une zone invisible à sa taille pour le glisser.
  useEffect(() => {
    if (!carte) return
    carte.couche.setElements(poses)
    if (!modifiable) return
    const poignees = poses.map((e, i) => {
      const element = document.createElement('div')
      element.className = 'el-zone'
      element.title = `${MODELES[e.modele].nom} ${i + 1} : glisser pour déplacer`
      element.addEventListener('click', (c) => c.stopPropagation())
      const poignee = new ml.Marker({ element, draggable: true, anchor: 'bottom' }).setLngLat([e.lng, e.lat]).addTo(carte.map)
      poignee.on('drag', () => carte.couche.deplacer(e.id, point(poignee.getLngLat())))
      poignee.on('dragend', () => {
        const ou = point(poignee.getLngLat())
        derniers.current.changer(i, { latitude: ou.lat, longitude: ou.lng })
      })
      return poignee
    })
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
      poignees.forEach((p) => p.remove())
    }
  }, [carte, poses, modifiable])

  if (panne) return <LeafletPosition {...props} />
  const nom = (e, i) => `${MODELES[e.modele].nom} ${i + 1}`
  const choisir = (cle) => {
    setOutil(outil === cle ? '' : cle)
    // La position de la mission est connue : on y va directement.
    if (outil !== cle && carte && position && carte.map.getZoom() < ZOOM_VISIBLE) carte.map.flyTo({ ...pres(position), duration: 1500 })
  }
  return (
    <div ref={cadre} className={'position-3d' + (loin ? ' el-loin' : poses.length ? ' el-pres' : '')}>
      <div
        ref={hote}
        className="position-3d-carte"
        role="region"
        aria-label={label || 'Carte de la mission'}
        onDragOver={(e) => e.dataTransfer.types.includes('text/x-element') && e.preventDefault()}
        onDrop={(e) => {
          const modele = e.dataTransfer.getData('text/x-element')
          if (!carte || !MODELES[modele]) return
          e.preventDefault()
          const box = hote.current.getBoundingClientRect()
          placer(modele, point(carte.map.unproject([e.clientX - box.left, e.clientY - box.top])))
        }}
      />
      {modifiable && (
        <div className="el-palette" role="group" aria-label="Ajouter un élément 3D">
          <b>Éléments</b>
          {Object.entries(MODELES).map(([cle, m]) => (
            <button
              key={cle}
              type="button"
              aria-pressed={outil === cle}
              title={`${m.nom} : cliquer puis choisir la position, ou glisser sur la carte`}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/x-element', cle)
                e.dataTransfer.effectAllowed = 'copy'
              }}
              onClick={() => choisir(cle)}
            >
              <img src={m.image} alt="" draggable={false} />
              {m.nom}
            </button>
          ))}
        </div>
      )}
      {outil && (
        <div className="el-aide" role="status">
          {loin ? 'Cliquez sur le lieu pour vous en approcher.' : `Cliquez à l’endroit où poser : ${MODELES[outil].nom}.`}
        </div>
      )}
      {poses.length > 0 && (
        <ul className="el-liste" aria-label="Éléments 3D posés">
          {poses.map((e, i) => (
            <li key={e.id}>
              {nom(e, i)}
              <button type="button" aria-label={`Voir ${nom(e, i)}`} title="Voir de près" onClick={() => carte?.map.flyTo({ ...pres(e), duration: 1200 })}>
                <Crosshair size={14} />
              </button>
              {modifiable && (
                <>
                  <button type="button" aria-label={`Tourner ${nom(e, i)} à gauche`} title="Tourner à gauche" onClick={() => changer(i, { orientation: (e.orientation + 315) % 360 })}>
                    <RotateCcw size={14} />
                  </button>
                  <button type="button" aria-label={`Tourner ${nom(e, i)} à droite`} title="Tourner à droite" onClick={() => changer(i, { orientation: (e.orientation + 45) % 360 })}>
                    <RotateCw size={14} />
                  </button>
                  <button type="button" aria-label={`Retirer ${nom(e, i)}`} title="Retirer" onClick={() => onElements(elements.filter((_, j) => j !== i))}>
                    <Trash2 size={14} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
