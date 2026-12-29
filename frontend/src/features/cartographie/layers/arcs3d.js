import { LngLat, MercatorCoordinate } from 'maplibre-gl'
import { ZOOM_VISIBLE } from '../utils/echelle.js'
import { couper, elever } from '../utils/unites.js'

// Couche de la vue 3D : les traits plats ne quittent pas le sol, ceux-ci passent au-dessus du relief.
// MapLibre donne la matrice de chaque image ; les arcs sont tracés sur un calque placé sous les repères.
export function createArcsLayer() {
  let carte, toile
  let traits = []
  return {
    id: 'gm-liaisons-3d',
    type: 'custom',
    renderingMode: '3d',
    onAdd(map) {
      carte = map
      toile = document.createElement('canvas')
      Object.assign(toile.style, { position: 'absolute', left: 0, top: 0, pointerEvents: 'none' })
      map.getCanvas().after(toile)
    },
    onRemove() {
      toile.remove()
      carte = null
    },
    setLiaisons({ features }) {
      traits = features
      carte?.triggerRepaint()
    },
    render(gl, { defaultProjectionData: { mainMatrix: m } }) {
      const { clientWidth: largeur, clientHeight: hauteur } = carte.getCanvas()
      const ratio = devicePixelRatio || 1
      if (toile.width !== Math.round(largeur * ratio) || toile.height !== Math.round(hauteur * ratio)) {
        toile.width = Math.round(largeur * ratio)
        toile.height = Math.round(hauteur * ratio)
        Object.assign(toile.style, { width: `${largeur}px`, height: `${hauteur}px` })
      }
      const dessin = toile.getContext('2d')
      dessin.setTransform(ratio, 0, 0, ratio, 0, 0)
      dessin.clearRect(0, 0, largeur, hauteur)
      const sol = (p) => carte.queryTerrainElevation(p) || 0
      for (const { properties, geometry } of traits) {
        const a = geometry.coordinates[0]
        const b = (carte.getZoom() >= ZOOM_VISIBLE && properties.agent) || geometry.coordinates.at(-1)
        const trace = new Path2D()
        const arc = elever(a, b, LngLat.convert(a).distanceTo(LngLat.convert(b)), sol(a), sol(b), carte.getBearing()).map(([lng, lat, altitude]) => {
          const { x, y, z } = MercatorCoordinate.fromLngLat([lng, lat], altitude)
          return [0, 1, 3].map((k) => m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12])
        })
        const pixel = ([x, y, w]) => [(x / w + 1) * (largeur / 2), (1 - y / w) * (hauteur / 2)]
        let fin = null
        for (let i = 1; i < arc.length; i++) {
          const segment = couper(arc[i - 1], arc[i])
          if (!segment) continue
          if (segment[0] !== fin) trace.moveTo(...pixel(segment[0]))
          trace.lineTo(...pixel(segment[1]))
          fin = segment[1]
        }
        dessin.setLineDash([10, 7])
        dessin.globalAlpha = properties.opacite
        // Liseré clair : l'arc reste lisible sur le satellite comme sur le plan.
        dessin.strokeStyle = '#ffffff'
        dessin.lineWidth = properties.trait + 3
        dessin.stroke(trace)
        dessin.strokeStyle = properties.couleur
        dessin.lineWidth = properties.trait + 0.5
        dessin.stroke(trace)
      }
    },
  }
}
