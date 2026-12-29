// Noms des lieux, dessinés sur un canevas au-dessus de la carte.
import { wrap } from '../utils/events.js'

export function available(map, p) {
  return p && Math.abs(p.lat) <= 85.05113 && Math.abs(p.lng) <= 180
}
export function drawLabels(map, canvas, places, hydro, admin, plan, local) {
  const ctx = canvas.getContext('2d'),
    { clientWidth: w, clientHeight: h } = canvas
  const d = Math.min(2, devicePixelRatio)
  if (
    canvas.width !== Math.round(w * d) ||
    canvas.height !== Math.round(h * d)
  ) {
    canvas.width = w * d
    canvas.height = h * d
  }
  ctx.setTransform(d, 0, 0, d, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const z = map.getZoom(),
    bounds = map.getBounds(),
    blocks = [],
    hits = []
  ctx.textAlign = 'center'
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(2,9,22,.78)'
  ctx.lineJoin = 'round'
  if (z < 0.15) {
    local.hits = []
    return
  }
  for (const p of places) {
    if (
      p.rank > z + 1.2 ||
      (z < 2.1 && p.kind !== 'country') ||
      !bounds.contains([p.lng, p.lat]) ||
      (p.kind === 'country' && z > 7) ||
      (plan && z >= 8 && p.kind === 'city') || // le plan écrit déjà le nom des villes
      (['commune', 'province'].includes(p.kind) && !admin) ||
      (!hydro && ['river', 'valley', 'dam'].includes(p.kind))
    )
      continue
    if (!available(map, p)) continue
    const { x, y } = map.project([p.lng, p.lat])
    if (x < 5 || x > w - 5 || y < 12 || y > h - 5) continue
    // On the globe, skip places on the far side (screen point maps elsewhere)
    const back = map.unproject([x, y])
    if (Math.abs(back.lat - p.lat) > 0.5 || Math.abs(wrap(back.lng - p.lng)) > 0.5)
      continue
    const wide = p.kind === 'country',
      water = ['river', 'dam', 'valley'].includes(p.kind)

    ctx.font = (wide ? '650 11px' : '600 12px') + ' Inter, sans-serif'
    const size = ctx.measureText(p.name).width / 2 + 10
    if (
      blocks.some(
        ([a, b, c]) => Math.abs(a - x) < size + c && Math.abs(b - y) < 24,
      )
    )
      continue
    blocks.push([x, y, size])
    hits.push({ x, y, size, p })
    ctx.fillStyle = water
      ? '#80e6ff'
      : wide
        ? '#eff8f2'
        : p.kind === 'mountain'
          ? '#ffd580'
          : 'white'
    ctx.strokeText(p.name, x, y - 6)
    ctx.fillText(p.name, x, y - 6)
    if (!wide) {
      ctx.beginPath()
      ctx.arc(x, y + 1, 2.7, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fill()
    }
  }
  local.hits = hits
}
