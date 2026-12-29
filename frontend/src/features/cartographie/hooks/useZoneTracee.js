import { useEffect, useRef, useState } from 'react'
import * as ml from '../services/maplibre.js'
import { toast } from '#shared/utils/toastStore.js'
import { approche } from '../utils/echelle.js'
import { ZOOM_ZONE, point } from '../utils/vue.js'
import { ajouter, contourZone, decaler, dernierClic, MAX_POIGNEES, MAX_POINTS, milieu, zoneCroisee } from '../utils/zones.js'

// Zone de la mission [[lng, lat], …] : tracé point par point, puis poignées pour l'ajuster.
export function useZoneTracee(carte, { zone, onZone, position, onPick, outil, setOutil, modifiable }) {
  const clics = useRef([]) // points de la zone dans l'ordre des clics
  const [nouvelle, setNouvelle] = useState(false) // zone polygonale choisie, premier point attendu
  const latest = useRef(onZone)
  useEffect(() => {
    latest.current = onZone
  })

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
  const retirerDernier = () => onZone(zone.toSpliced(dernierClic(zone, clics.current), 1))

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
        if (!zoneCroisee(suite)) return latest.current(suite)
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

  return { nouvelle, setNouvelle, approcherZone, poserZone, ajouterPoint, retirerDernier }
}
