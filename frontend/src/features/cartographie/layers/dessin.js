import { ZOOM_ZONE, point } from '../utils/vue.js'
import { contourZone, tracer } from '../utils/zones.js'

// Cercle, rectangle et tracé libre : dessinés en glissant, sans déplacer la carte.
export function dessinerZone(map, gestes) {
  return (e) => {
    const { outil: choix } = gestes.current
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
      if (points.length > 2) gestes.current.poserZone(points)
      else source.setData(contourZone(gestes.current.zone))
    }
    map.on('mousemove', suivre)
    map.on('touchmove', suivre)
    for (const fin of ['mouseup', 'touchend', 'touchcancel']) window.addEventListener(fin, finir)
  }
}
