import { distance, contains } from '../geo/math.js'
export const fields = [
  'temperature_2m',
  'apparent_temperature',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'relative_humidity_2m',
  'precipitation',
  'pressure_msl',
  'cloud_cover',
  'uv_index',
  'visibility',
  'weather_code',
]
export const daily = [
  'temperature_2m_min',
  'temperature_2m_max',
  'sunrise',
  'sunset',
  'precipitation_sum',
  'weather_code',
]
export function locate([lat, lng], cities, areas) {
  const point = [lat, lng]
  const feature = areas.features.find((f) => contains(f.geometry, point))
  const id = feature ? Number(feature.properties.shapeISO.slice(-2)) - 1 : null
  let km = Infinity,
    city
  for (const c of cities) {
    const d = distance(point, [c.lat, c.lng])
    if (d < km) {
      km = d
      city = c
    }
  }
  return { id, km, closest: city, city: id !== null || km < 35 ? city : null }
}
export function cityURL(city, zone = 'Africa/Casablanca') {
  const params = new URLSearchParams({
    latitude: city.lat,
    longitude: city.lng,
    current: fields.join(','),
    hourly: fields.join(','),
    daily: daily.join(','),
    timeformat: 'unixtime',
    timezone: zone,
    past_days: 2,
    forecast_days: 7,
  })
  return 'https://api.open-meteo.com/v1/forecast?' + params
}
export function validateCity(row) {
  for (const [block, keys, n] of [
    ['hourly', fields, 216],
    ['daily', daily, 9],
  ]) {
    const b = row?.[block]
    if (
      !b ||
      ['time', ...keys].some(
        (k) =>
          !Array.isArray(b[k]) ||
          b[k].length !== n ||
          !b[k].every(Number.isFinite),
      )
    )
      throw Error('Missing city forecast')
    if (
      b.time.some(
        (v, i) =>
          i && v - b.time[i - 1] !== (block === 'hourly' ? 3600 : 86400),
      )
    )
      throw Error('Bad time steps')
  }
  return row
}
export function observeLocation(geo, follow, accept, reject, doc = document) {
  let watch,
    active = true
  const options = {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: follow ? 10000 : 0,
  }
  function stop() {
    if (watch !== undefined) {
      geo.clearWatch(watch)
      watch = undefined
    }
  }
  let generation = 0
  function start() {
    stop()
    const token = ++generation
    if (doc.hidden || !active) return
    const ok = ({ coords: c }) => {
      if (!active || token !== generation || doc.hidden) return
      if (
        !Number.isFinite(c?.latitude) ||
        Math.abs(c.latitude) > 90 ||
        !Number.isFinite(c.longitude) ||
        Math.abs(c.longitude) > 180 ||
        !Number.isFinite(c.accuracy) ||
        c.accuracy < 0
      ) {
        error({ code: 2 })
        return
      }
      accept({ lat: c.latitude, lng: c.longitude, accuracy: c.accuracy })
    }
    const error = (e) => {
      if (active && token === generation) {
        if (follow && [2, 3].includes(e.code)) {
          reject(e.code, true)
          return
        }
        active = false
        stop()
        reject(e.code)
      }
    }
    try {
      if (follow) watch = geo.watchPosition(ok, error, options)
      else geo.getCurrentPosition(ok, error, options)
    } catch (e) {
      error({ code: e.name === 'SecurityError' ? 1 : 2 })
    }
  }
  function pause() {
    generation++
    stop()
  }
  doc.defaultView?.addEventListener('pagehide', pause)
  doc.defaultView?.addEventListener('pageshow', start)
  doc.addEventListener('visibilitychange', start)
  start()
  return () => {
    active = false
    stop()
    doc.removeEventListener('visibilitychange', start)
    doc.defaultView?.removeEventListener('pagehide', pause)
    doc.defaultView?.removeEventListener('pageshow', start)
  }
}

export function currentWeather(row, ms) {
  const c = row?.current
  if (
    !Number.isFinite(c?.time) ||
    !Number.isFinite(c.interval) ||
    c.interval <= 0 ||
    c.interval > 3600 ||
    fields.some((k) => !Number.isFinite(c[k]))
  )
    return null
  return c.time * 1000 <= ms && ms < (c.time + c.interval) * 1000 ? c : null
}
export function locationIssue(win) {
  if (!win.isSecureContext) return 4
  const policy = win.document?.permissionsPolicy ?? win.document?.featurePolicy
  if (policy?.allowsFeature && !policy.allowsFeature('geolocation')) return 5
  if (!win.navigator.geolocation) return 2
  return null
}
