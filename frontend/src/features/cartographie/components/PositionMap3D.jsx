import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Crosshair, Map as MapIcon } from 'lucide-react'
import LeafletPosition from './LeafletPosition.jsx'
import { toast } from '#shared/utils/toastStore.js'
import { approche, INCLINAISON, ZOOM_VISIBLE } from '../utils/echelle.js'
import { pourCarte } from '../utils/modeles.js'
import { contenu, entree } from '../utils/contenu.js'
import { disposer } from '../utils/formes.js'
import { point, pres, round } from '../utils/vue.js'
import { usePositionMap } from '../hooks/usePositionMap.js'
import { useApproche, useEpingle, useFond } from '../hooks/usePositionView.js'
import { useZoneTracee } from '../hooks/useZoneTracee.js'
import { useElementsPoses } from '../hooks/useElementsPoses.js'
import Palette from './Palette.jsx'
import { AideOutil, BarreElement, ListeZone } from './PositionControls.jsx'
import '../styles/elements.css'

const MAX_ELEMENTS = 50 // même limite que le serveur
const ZOOM_FORME = 19.5 // une forme entière
const AUCUN = []

// Carte d'une mission : sa position (épingle), sa zone [[lng, lat], …] et ses éléments 3D { modele, latitude, longitude, orientation }.
// Avec `onPick`, `onElements` et `onZone`, un clic place la position, l'élément choisi dans la palette ou un point de la zone.
export default function PositionMap3D(props) {
  const { position, label, elements, onPick, onElements, zone = AUCUN, onZone, palette } = props
  const modifiable = Boolean(onPick)
  const { cadre, hote, gestesRef, carte, panne, loin } = usePositionMap({ position, elements, zone, modifiable })
  const [satellite, setSatellite] = useState(false)
  const [outil, setOutil] = useState(null)
  const [forme, setForme] = useState(null) // dernière forme posée, à retirer d'un clic tant que rien n'a changé
  const [choisi, setChoisi] = useState(null) // élément dont la barre est ouverte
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

  useFond(carte, satellite)
  useEpingle(carte, position, label)
  useApproche(carte, outil, { zone, position })
  const { nouvelle, setNouvelle, approcherZone, poserZone, ajouterPoint, retirerDernier } = useZoneTracee(carte, { zone, onZone, position, onPick, outil, setOutil, modifiable })
  const barre = useElementsPoses(carte, { poses, changer, choisi, setChoisi, modifiable })
  const clic = (e) => {
    if (outil?.zone === 'polygone') ajouterPoint(point(e.lngLat), e.point)
    else if (outil?.zone) approcherZone(point(e.lngLat))
    else if (outil) placer(outil, point(e.lngLat))
    else if (choisi !== null) setChoisi(null) // un clic à côté referme la barre, sans déplacer la mission
    else onPick?.(point(e.lngLat))
  }
  useEffect(() => {
    gestesRef.current = { clic, outil, zone, poserZone }
  })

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
      {outil && <AideOutil {...{ outil, loin, zone, nouvelle }} />}
      {onZone && zone.length > 0 && <ListeZone zone={zone} onRetirerDernier={retirerDernier} onRetirer={() => onZone([])} />}
      {modifiable && e &&
        createPortal(
          <BarreElement
            element={e}
            rang={choisi + 1}
            onTourner={(angle) => changer(choisi, { orientation: (e.orientation + angle) % 360 })}
            onRetirer={() => retirer(elements.filter((_, j) => j !== choisi))}
            onRetirerForme={forme?.suite === elements && choisi >= forme.avant.length ? () => retirer(forme.avant) : undefined}
          />,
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
