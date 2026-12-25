const rad = Math.PI / 180
export function distance(a, b) {
  const [lat, lng] = a,
    [y, x] = b
  const v =
    Math.sin(((y - lat) * rad) / 2) ** 2 +
    Math.cos(lat * rad) *
      Math.cos(y * rad) *
      Math.sin(((x - lng) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(Math.min(v, 1)))
}
export function measure(points, polygon = false) {
  if (polygon) {
    if (points.length < 3) return 0
    const integral = points.reduce((s, [lat, lng], i) => {
      const [y, x] = points[(i + 1) % points.length]
      return s + (x - lng) * rad * (Math.sin(y * rad) + Math.sin(lat * rad))
    }, 0)
    return (Math.abs(integral) * 6371 ** 2) / 2
  }
  return points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0)
}
function ring([y, x], coords) {
  let inside = false
  for (let i = 0, j = coords.length - 1; i < coords.length; j = i++) {
    const [a, b] = coords[i],
      [c, d] = coords[j]
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a)
      inside = !inside
  }
  return inside
}
export function contains(geometry, point) {
  const polygons =
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  return polygons.some(
    ([outer, ...holes]) =>
      ring(point, outer) && !holes.some((h) => ring(point, h)),
  )
}
export function pixel([lat, lng]) {
  return [
    ((lng / 360) * 128 + 7) * 256,
    (14 - (64 * Math.asinh(Math.tan(lat * rad))) / Math.PI) * 256,
  ]
}
export function coords(x, y) {
  return [
    Math.atan(Math.sinh(((14 - y / 256) * Math.PI) / 64)) / rad,
    ((x / 256 - 7) * 360) / 128,
  ]
}
export function elevation(grid, point) {
  const [x, y] = pixel(point).map(Math.floor)
  if (!grid || x < 0 || x >= 1792 || y < 0 || y >= 1792) return null
  return grid[y * 1792 + x]
}
export function infer(input, model) {
  const tf = new Map()
  for (const raw of input
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
    .split(/\s+/)) {
    const word = ' ' + raw + ' '
    for (const n of [3, 4]) {
      for (let i = 0; i <= Math.max(0, word.length - n); i++) {
        const id = model.vocab[word.slice(i, i + n)]
        if (Number.isInteger(id)) tf.set(id, (tf.get(id) || 0) + model.idf[id])
      }
      if (word.length <= n) break
    }
  }
  const norm = Math.hypot(...tf.values()) || 1
  let best = 0.43,
    topic = 'unknown'
  for (const [label, row] of model.examples) {
    const score = row.reduce((s, [i, v]) => s + v * (tf.get(i) || 0), 0) / norm
    if (score > best) {
      best = score
      topic = label
    }
  }
  return topic
}
export function annual(site, year) {
  const rows = Object.entries(site.months).filter(([key]) =>
    key.startsWith(String(year)),
  )
  if (rows.length !== 12) return null
  const sum = rows.reduce(
    ([temp, rain, days], [key, [t, p]]) => {
      const n = new Date(Date.UTC(year, Number(key.slice(-2)), 0)).getUTCDate()
      return [temp + t * n, rain + p, days + n]
    },
    [0, 0, 0],
  )
  return [+(sum[0] / sum[2]).toFixed(1), +sum[1].toFixed(1)]
}
