import { useEffect, useRef, useState } from 'react'
import * as ml from '../services/maplibre.js'
import { emprise } from '../utils/echelle.js'
import { MODELES } from '../utils/modeles.js'
import { point } from '../utils/vue.js'

// Support de la barre d'un élément : ses clics et ses touches ne doivent pas atteindre la carte.
function creerBarre() {
  const barre = document.createElement('div')
  barre.className = 'el-barre'
  for (const type of ['click', 'dblclick', 'mousedown', 'touchstart', 'keypress']) barre.addEventListener(type, (e) => e.stopPropagation())
  return barre
}

// Éléments 3D posés : une poignée par élément, et la barre de celui qui est choisi.
export function useElementsPoses(carte, { poses, changer, choisi, setChoisi, modifiable }) {
  const [barre] = useState(creerBarre)
  const zones3d = useRef([])
  const foyer = useRef(null) // bouton de la barre à garder actif quand les éléments sont recréés
  const latest = useRef(changer)
  useEffect(() => {
    latest.current = changer
  })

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
        latest.current(i, { latitude: ou.lat, longitude: ou.lng })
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
  }, [carte, poses, modifiable, barre, setChoisi])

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
    const hote = carte.map.getContainer()
    const b = barre.getBoundingClientRect()
    const c = hote.getBoundingClientRect()
    const p = hote.parentElement.querySelector('.el-palette')?.getBoundingClientRect()
    const gauche = p && b.top < p.bottom && c.width > 700 ? p.right : c.left
    const x = Math.min(0, b.left - gauche - 8) || Math.max(0, b.right - c.right + 56)
    const y = Math.min(0, b.top - c.top - 8)
    if (b.width && (x || y)) carte.map.panBy([x, y], { duration: 300 })
  }, [carte, choisi, barre])

  return barre
}
