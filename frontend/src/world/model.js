import { clockMs, gridMatches } from '../weather/time.js'
import { frame, sample, vector, palettes, ramp } from '../weather/field.js'
export const variables = [
  'temperature_2m',
  'wind_speed_10m',
  'wind_direction_10m',
  'cloud_cover',
  'precipitation',
  'relative_humidity_2m',
  'pressure_msl',
]
export const nodes = Array.from({ length: 84 }, (_, i) => [
  75 - Math.floor(i / 12) * 25,
  (i % 12) * 30 - 180,
])
export function checkWorld(data) {
  const clock = data.rows?.[0]?.hourly?.time
  if (
    !Number.isFinite(data.at) ||
    data.rows?.length !== 84 ||
    clock?.length !== 120 ||
    clock.some(
      (t, i) => !Number.isFinite(t) || (i && t !== clock[i - 1] + 3600),
    )
  )
    throw Error('Invalid UTC grid')
  for (const [i, r] of data.rows.entries()) {
    const h = r.hourly
    if (
      !Number.isFinite(r.latitude) ||
      !Number.isFinite(r.longitude) ||
      Math.abs(r.latitude - nodes[i][0]) > 1 ||
      Math.abs(wrap(r.longitude - nodes[i][1])) > 1 ||
      h?.time?.length !== 120 ||
      clock.some((t, j) => h.time[j] !== t) ||
      variables.some(
        (k) => h[k]?.length !== 120 || !h[k].every(Number.isFinite),
      )
    )
      throw Error('Invalid frame')
  }
  return data
}
export const wrap = (x) => ((((x + 180) % 360) + 360) % 360) - 180
// Public fixed grid only. Personal or searched locations never enter this cache.
let lastWorld
export async function getWorld(signal, force = false) {
  if (
    lastWorld &&
    clockMs() >= lastWorld.at &&
    clockMs() - lastWorld.at < (force ? 60000 : 1800000) &&
    gridMatches(lastWorld.rows[0].hourly.time, clockMs())
  )
    return lastWorld
  const args = new URLSearchParams({
    latitude: nodes.map((p) => p[0]).join(','),
    longitude: nodes.map((p) => p[1]).join(','),
    hourly: variables.join(','),
    past_days: 2,
    forecast_days: 3,
    timeformat: 'unixtime',
  })
  const r = await fetch('https://api.open-meteo.com/v1/forecast?' + args, {
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
  })
  if (!r.ok) throw Error('Model')
  const rows = await r.json()
  const data = checkWorld({ at: clockMs(), rows })
  if (!gridMatches(rows[0].hourly.time, data.at))
    throw Error('Outdated UTC grid')
  lastWorld = data
  return lastWorld
}
export function fieldAt(rows, i, key) {
  const points = rows.map(({ hourly: h }) => [
    h[key]?.[i] || 0,
    ...vector(h.wind_speed_10m[i], h.wind_direction_10m[i]),
  ])
  return (lat, lng) => {
    if (Math.abs(lat) > 75) return null
    const x = (wrap(lng) + 180) / 30,
      y = (75 - lat) / 25,
      a = Math.floor(x) % 12,
      b = Math.min(5, Math.floor(y)),
      u = x - Math.floor(x),
      v = y - b
    const j = b * 12 + a,
      k = b * 12 + ((a + 1) % 12)
    return [0, 1, 2].map(
      (t) =>
        (points[j][t] * (1 - u) + points[k][t] * u) * (1 - v) +
        (points[j + 12][t] * (1 - u) + points[k + 12][t] * u) * v,
    )
  }
}
export function solar(ts) {
  const rad = Math.PI / 180,
    day = ts / 86400 + 2440587.5 - 2451545
  const g = rad * (357.529 + 0.98560028 * day),
    l =
      rad *
      (280.459 +
        0.98564736 * day +
        1.915 * Math.sin(g) +
        0.02 * Math.sin(2 * g)),
    e = rad * (23.439 - 0.00000036 * day)
  const dec = Math.asin(Math.sin(e) * Math.sin(l)),
    lon =
      Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) -
      rad * (280.46061837 + 360.98564736629 * day)
  return (lat, lng) =>
    Math.sin(lat * rad) * Math.sin(dec) +
    Math.cos(lat * rad) * Math.cos(dec) * Math.cos(lng * rad - lon)
}
export function refine(world, rows, index, key) {
  if (!world || !rows || index < 0 || !palettes[key]) return world
  const fixed = frame(rows, index, key)
  return (lat, lng) => {
    const global = world(lat, lng)
    if (!global || lat < 16 || lat > 41 || lng < -22 || lng > 4) return global
    const near = sample(fixed, lat, lng)
    return near
      ? global.map((v, k) => v * (1 - near[3]) + near[k] * near[3])
      : global
  }
}
export function paint(field, key, night, time, z = 0, tx = 0, ty = 0) {
  const canvas = document.createElement('canvas')
  const n = (canvas.width = canvas.height = z < 2 ? 160 : 80),
    ctx = canvas.getContext('2d'),
    image = ctx.createImageData(n, n)
  if (!night && !palettes[key])
    return new Promise((resolve) =>
      canvas.toBlob(async (b) => resolve(await b.arrayBuffer())),
    )
  const sun = solar(time),
    scale = palettes[key],
    lut = scale && ramp(scale)
  for (let y = 0; y < n; y++) {
    const lat =
      (Math.atan(
        Math.sinh(Math.PI * (1 - (2 * (ty + (y + 0.5) / n)) / 2 ** z)),
      ) *
        180) /
      Math.PI
    for (let x = 0; x < n; x++) {
      const lng = ((tx + (x + 0.5) / n) / 2 ** z) * 360 - 180
      const dark = night
        ? 0.67 * Math.max(0, Math.min(1, 0.45 - sun(lat, lng) * 5))
        : 0
      const sample = scale && field?.(lat, lng),
        p = (y * n + x) * 4
      const c = sample
        ? lut[
            Math.max(
              0,
              Math.min(
                255,
                Math.round(
                  (255 * (sample[0] - scale[0])) / (scale[1] - scale[0]),
                ),
              ),
            )
          ]
        : [6, 16, 38]
      const alpha = sample
        ? key === 'precipitation'
          ? Math.min(0.9, sample[0] * 1.4)
          : key === 'cloud_cover'
            ? sample[0] * 0.008
            : 0.62
        : 0
      const a = alpha * Math.max(0, Math.min(1, (75 - Math.abs(lat)) / 5))
      const total = a + (1 - a) * dark
      if (!total) continue
      for (let k = 0; k < 3; k++)
        image.data[p + k] =
          (c[k] * a * (1 - dark) + [4, 12, 36][k] * dark) / total
      image.data[p + 3] = 255 * total
    }
  }
  ctx.putImageData(image, 0, 0)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) =>
      blob ? blob.arrayBuffer().then(resolve, reject) : reject(Error('Raster')),
    ),
  )
}
export function trend(years) {
  const n = years.length,
    mean = years.reduce((a, b) => a + b, 0) / n,
    mid = (n - 1) / 2
  if (n < 2 || !years.every(Number.isFinite)) return null
  return (
    (years.reduce((s, y, i) => s + (i - mid) * (y - mean), 0) /
      years.reduce((s, y, i) => s + (i - mid) ** 2, 0)) *
    10
  )
}

export function eventCounts(events) {
  const groups = new Map(),
    seen = new Set()
  for (const item of events) {
    if (!item.id || seen.has(item.id)) continue
    const id = item.categories?.[0]?.id
    if (!id) continue
    seen.add(item.id)
    groups.set(id, (groups.get(id) || 0) + 1)
  }
  return [...groups].sort((a, b) => b[1] - a[1])
}
