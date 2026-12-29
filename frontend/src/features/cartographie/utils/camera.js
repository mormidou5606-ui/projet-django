import { distanceKm } from './geo.js'
import { ZOOM_MIN } from './cadre.js'

// Place prise par le panneau des missions et la barre d'outils au-dessus de la carte.
export function marges() {
  const bas = innerWidth <= 760 // le panneau passe en bas, sur 42 % de la hauteur au plus
  const side = document.querySelector('.gm-side')?.getBoundingClientRect()
  const tools = document.querySelector('.gm-tools')?.getBoundingClientRect()
  const earth = document.querySelector('.earth')?.getBoundingClientRect()
  if (!side || !tools || !earth) return 40
  return { top: tools.bottom - earth.top + 16, right: 64, bottom: bas ? earth.height * 0.42 + 20 : 24, left: bas ? 16 : side.right - earth.left + 16 + (earth.right - side.right) * 0.13 } // un peu à droite du centre
}

// Vue centrée sur l'unité responsable, assez large pour garder aussi le lieu de la mission à l'écran.
export function vueUnite(responsable, m) {
  const { top, right, bottom, left } = marges()
  const { width, height } = document.querySelector('.earth').getBoundingClientRect()
  const metres = m.pos ? distanceKm([responsable, m.pos]) * 1000 : 0
  const portee = Math.min(width - left - right, height - top - bottom) * 0.4
  const zoom = metres ? Math.log2((78271 * Math.cos((responsable.lat * Math.PI) / 180) * portee) / metres) : 13
  // Le repère est placé sous le milieu de la zone libre, pour laisser la place à la popup.
  return { center: [responsable.lng, responsable.lat], zoom: Math.min(14, Math.max(ZOOM_MIN, zoom)), offset: [(left - right) / 2, (top - bottom) / 2 + 80] }
}

// Vue qui contient toutes les positions { lat, lng }.
export function vueEnsemble(pts) {
  const lats = pts.map((p) => p.lat),
    lngs = pts.map((p) => p.lng)
  const span = Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lngs) - Math.min(...lngs), 0.5)
  return {
    center: [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2],
    zoom: Math.min(9, Math.max(3.5, Math.log2(360 / span) - 0.6)),
  }
}
