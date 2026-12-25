// All model timestamps are UTC unix seconds. Presentation uses Africa/Casablanca.
export const units = {
  temperature_2m: '°C',
  wind_speed_10m: 'km/h',
  precipitation: 'mm',
  relative_humidity_2m: '%',
  pressure_msl: 'hPa',
  cloud_cover: '%',
}
export const palettes = {
  temperature_2m: [
    -5,
    35,
    [
      '#423c96',
      '#4673bf',
      '#29a0c3',
      '#28b6ac',
      '#60be88',
      '#decb60',
      '#ee984c',
      '#d65048',
      '#a1345e',
    ],
  ],
  wind_speed_10m: [
    0,
    60,
    [
      '#193560',
      '#245291',
      '#19839f',
      '#12b7ac',
      '#70cb85',
      '#f0c250',
      '#f27046',
      '#bf4279',
    ],
  ],
  precipitation: [
    0,
    8,
    [
      '#1b3553',
      '#285fb6',
      '#12b7c7',
      '#50d085',
      '#f4d467',
      '#f06b54',
      '#ad3472',
    ],
  ],
  relative_humidity_2m: [
    0,
    100,
    ['#b3794b', '#cbba76', '#55ba9c', '#297db6', '#45388c'],
  ],
  pressure_msl: [
    990,
    1040,
    ['#763483', '#534f9f', '#2b8ca6', '#2ab79a', '#dfb456', '#cc6653'],
  ],
  cloud_cover: [
    0,
    100,
    ['#142a45', '#3b5770', '#7c96ad', '#c8d8dd', '#f8fcfd'],
  ],
}
export function vector(speed, from) {
  const angle = (from * Math.PI) / 180
  return [-speed * Math.sin(angle), speed * Math.cos(angle)]
}
export function ramp([, , colors]) {
  const stops = colors.map((s) =>
    [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)),
  )
  return Array.from({ length: 256 }, (_, i) => {
    const p = (i / 255) * (stops.length - 1),
      a = Math.min(Math.floor(p), stops.length - 2)
    return stops[a].map((v, k) =>
      Math.round(v + (p - a) * (stops[a + 1][k] - v)),
    )
  })
}
export function currentSlot(time, seconds) {
  return Math.max(
    0,
    time.findLastIndex((t) => t <= seconds),
  )
}
export function nearest(time, target) {
  return time.reduce(
    (a, t, i) => (Math.abs(t - target) < Math.abs(time[a] - target) ? i : a),
    0,
  )
}
export function frame(rows, index, key) {
  return rows.flatMap(({ latitude, longitude, hourly }) => {
    const value = hourly[key][index],
      speed = hourly.wind_speed_10m[index],
      dir = hourly.wind_direction_10m[index]
    if (![value, speed, dir].every(Number.isFinite)) return []
    const [u, v] = vector(speed, dir)
    return [{ lat: latitude, lng: longitude, value, u, v }]
  })
}
export function sample(points, lat, lng) {
  let mass = 0,
    u = 0,
    v = 0,
    value = 0,
    min = Infinity
  const factor = Math.cos((lat * Math.PI) / 180)
  for (const p of points) {
    const d = (lat - p.lat) ** 2 + ((lng - p.lng) * factor) ** 2
    min = Math.min(min, d)
    const w = 1 / Math.max(0.00001, d)
    mass += w
    u += p.u * w
    v += p.v * w
    value += p.value * w
  }
  if (!mass || min > 16) return null
  return [
    value / mass,
    u / mass,
    v / mass,
    Math.min(1, (4 - Math.sqrt(min)) / 1.5),
  ]
}
export function windowStats(values, index, length = 24) {
  const series = values.slice(index, index + length)
  if (!series.length || !series.every(Number.isFinite)) return null
  const sum = series.reduce((a, b) => a + b, 0)
  return {
    n: series.length,
    min: Math.min(...series),
    max: Math.max(...series),
    sum,
    mean: sum / series.length,
    delta: series.at(-1) - series[0],
  }
}
export function anomalies(hourly, index) {
  return Object.keys(units).filter((key) => {
    const values = hourly[key],
      history = values
        .slice(Math.max(0, index - 48), index)
        .filter(Number.isFinite)
    if (history.length < 24 || !Number.isFinite(values[index])) return false
    const mean = history.reduce((s, v) => s + v, 0) / history.length
    const sigma = Math.sqrt(
      history.reduce((s, v) => s + (v - mean) ** 2, 0) / history.length,
    )
    return (
      Math.abs(values[index] - mean) >
      3 * Math.max(sigma, key === 'precipitation' ? 0.2 : 1)
    )
  })
}
export function validate(rows, count, fields) {
  if (!Array.isArray(rows) || rows.length !== count)
    throw Error('Incomplete coverage')
  const clock = rows[0]?.hourly?.time
  if (
    clock?.length !== 216 ||
    clock.some(
      (t, i) => !Number.isFinite(t) || (i && t - clock[i - 1] !== 3600),
    )
  )
    throw Error('Invalid cadence')
  for (const p of rows) {
    if (
      !Number.isFinite(p.latitude) ||
      !Number.isFinite(p.longitude) ||
      p.hourly.time.length !== clock.length ||
      p.hourly.time.some((v, i) => v !== clock[i])
    )
      throw Error('Misaligned grid')
    for (const name of fields) {
      const values = p.hourly[name]
      if (values?.length !== clock.length || !values.every(Number.isFinite))
        throw Error('Unavailable values')
    }
  }
  return rows
}
