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

// Cercle de `km` kilomètres de rayon, en GeoJSON.
export function circle({ lat, lng }, km, steps = 48) {
  const dLat = km / 110.574,
    dLng = km / (111.32 * Math.cos((lat * Math.PI) / 180))
  const ring = Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * 2 * Math.PI
    return [lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]
  })
  return { type: 'Polygon', coordinates: [ring] }
}

// Longueur d'un trajet { lat, lng }, en kilomètres.
export const distanceKm = (points) => measure(points.map(({ lat, lng }) => [lat, lng]))
