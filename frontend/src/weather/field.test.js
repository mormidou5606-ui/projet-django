import test from 'node:test'
import {
  locate,
  observeLocation,
  currentWeather,
  locationIssue,
  cityURL,
  validateCity,
  fields as localFields,
  daily,
} from './local.js'
import { moroccanPlaces } from '../places.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  anomalies,
  currentSlot,
  frame,
  nearest,
  palettes,
  ramp,
  sample,
  validate,
  vector,
  windowStats,
} from './field.js'
import { infer } from '../geo/math.js'
const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url)))
const { rows } = read('snapshot.json'),
  { fields } = read('network.json')
test('32 public sites and 216 synchronized slots', () => {
  assert.equal(validate(rows, 32, fields).length, 32)
  assert.equal(rows[0].hourly.time.length, 216)
  assert.throws(() => validate(rows.slice(1), 32, fields))
  const partial = structuredClone(rows)
  partial[0].hourly.cloud_cover[0] = null
  assert.throws(() => validate(partial, 32, fields))
})
test('meteorological direction points downwind in screen coordinates', () => {
  for (const [deg, u, v] of [
    [0, 0, 10],
    [90, -10, 0],
    [180, 0, -10],
    [270, 10, 0],
  ]) {
    const [x, y] = vector(10, deg)
    assert.ok(Math.abs(u - x) + Math.abs(v - y) < 1e-8)
  }
})
test('interpolation preserves samples, opposite vectors cancel and coverage is bounded', () => {
  const f = frame(rows, 12, 'temperature_2m')
  assert.ok(Math.abs(sample(f, f[0].lat, f[0].lng)[0] - f[0].value) < 0.01)
  assert.equal(sample(f, 0, 0), null)
  const p = { value: 12, u: 2, v: 5, lat: 30, lng: -5 }
  assert.deepEqual(
    sample([p, { ...p, u: -2, v: -5, lng: -7 }], 30, -6),
    [12, 0, 0, 1],
  )
  for (const scale of Object.values(palettes))
    assert.equal(ramp(scale).length, 256)
})
test('clock avoids future current values and handles the final window', () => {
  assert.equal(currentSlot([0, 3600, 7200], 3500), 0)
  assert.equal(nearest([0, 3600, 7200], 3500), 1)
  assert.equal(windowStats([0, 2, 4], 2).n, 1)
  assert.equal(windowStats([1, 3, 8], 0).sum, 12)
})
test('anomalies only consider earlier available hours', () => {
  const h = Object.fromEntries(
    Object.keys(palettes).map((k) => [k, Array(50).fill(0)]),
  )
  h.temperature_2m[48] = 9
  assert.deepEqual(anomalies(h, 48), ['temperature_2m'])
  assert.deepEqual(anomalies(h, 22), [])
})
test('local assistant handles French, Arabic, English and unknown questions', () => {
  const model = read('intents.json')
  for (const [text, topic] of [
    ['direction du vent', 'wind'],
    ['الرطوبة', 'humidity'],
    ['air pressure', 'pressure'],
    ['bulletin météo', 'weather'],
    ['compare cities', 'compare'],
    ['قارن بين المدينتين', 'compare'],
    ['résume les prévisions', 'weather'],
    ['variation de température', 'temp'],
    ['xyz009', 'unknown'],
  ])
    assert.equal(infer(text, model), topic)
})

test('private coordinates resolve locally, provider receives only the public city point', () => {
  const areas = read('../assets/morocco_regions.json')
  const near = locate([33.574222, -7.589777], moroccanPlaces, areas)
  assert.equal(near.id, 5)
  assert.equal(near.city.name, 'Casablanca')
  assert.equal(locate([34.02087, -6.841622], moroccanPlaces, areas).id, 3)
  assert.equal(locate([48, 2], moroccanPlaces, areas).city, null)
  const url = new URL(cityURL(near.city))
  assert.equal(url.searchParams.get('latitude'), '33.5731')
  assert.equal(url.searchParams.get('longitude'), '-7.5898')
  assert.equal(url.searchParams.get('forecast_days'), '7')
  assert.equal(url.searchParams.has('accuracy'), false)
})
function fakeGeo() {
  const doc = new EventTarget()
  doc.defaultView = new EventTarget()
  const calls = [],
    clears = []
  const api = {
    watchPosition(cb, error) {
      calls.push({ cb, error, watch: true })
      return calls.length - 1
    },
    getCurrentPosition(cb, error) {
      calls.push({ cb, error, watch: false })
    },
    clearWatch(n) {
      clears.push(n)
    },
  }
  return { doc, api, calls, clears }
}
test('one shot never starts tracking and ignores late callbacks', () => {
  const { doc, api, calls, clears } = fakeGeo()
  const end = observeLocation(api, false, assert.fail, assert.fail, doc)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].watch, false)
  end()
  calls[0].cb({ coords: {} })
  calls[0].error({ code: 1 })
  assert.deepEqual(clears, [])
})
test('follow pauses even for watch id zero, ignores stale callbacks and stops after cleanup', () => {
  const { doc, api, calls, clears } = fakeGeo()
  const points = []
  const end = observeLocation(
    api,
    true,
    (p) => points.push(p),
    assert.fail,
    doc,
  )
  assert.equal(calls[0].watch, true)
  const sample = {
    coords: {
      latitude: 34,
      longitude: -6,
      accuracy: 10,
      speed: 20,
      heading: 55,
    },
  }
  calls[0].cb(sample)
  doc.hidden = true
  doc.dispatchEvent(new Event('visibilitychange'))
  calls[0].cb(sample)
  assert.deepEqual(clears, [0])
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  calls[0].cb(sample)
  assert.deepEqual(points, [{ lat: 34, lng: -6, accuracy: 10 }])
  doc.defaultView.dispatchEvent(new Event('pagehide'))
  doc.defaultView.dispatchEvent(new Event('pageshow'))
  end()
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.deepEqual(clears, [0, 1, 2])
  assert.equal(calls.length, 3)
})
test('denied permission ends follow and prevents silent restart', () => {
  const { doc, api, calls, clears } = fakeGeo()
  const end = observeLocation(
    api,
    true,
    assert.fail,
    (code) => assert.equal(code, 1),
    doc,
  )
  calls[0].error({ code: 1 })
  doc.dispatchEvent(new Event('visibilitychange'))
  end()
  assert.deepEqual(clears, [0])
  assert.equal(calls.length, 1)
})
test('local forecast validates all metrics and rejects missing data', () => {
  const block = (keys, n, step) =>
    Object.fromEntries(
      ['time', ...keys].map((k) => [
        k,
        Array.from({ length: n }, (_, i) => (k === 'time' ? step * i : 0)),
      ]),
    )
  const row = {
    hourly: block(localFields, 216, 3600),
    daily: block(daily, 9, 86400),
  }
  assert.equal(validateCity(row), row)
  row.hourly.uv_index[25] = null
  assert.throws(() => validateCity(row))
})

test('GPS rejects insecure origins, policy blocks and missing providers separately', () => {
  assert.equal(locationIssue({ isSecureContext: false }), 4)
  assert.equal(
    locationIssue({
      isSecureContext: true,
      document: { permissionsPolicy: { allowsFeature: () => false } },
    }),
    5,
  )
  assert.equal(locationIssue({ isSecureContext: true, navigator: {} }), 2)
  assert.equal(
    locationIssue({ isSecureContext: true, navigator: { geolocation: {} } }),
    null,
  )
})
test('invalid coordinates cannot reach the map and unavailable follow can recover', () => {
  const { doc, api, calls } = fakeGeo()
  const errors = [],
    fixes = []
  const stop = observeLocation(
    api,
    true,
    (p) => fixes.push(p),
    (...args) => errors.push(args),
    doc,
  )
  calls[0].cb({ coords: { latitude: 91, longitude: 0, accuracy: 1 } })
  calls[0].error({ code: 3 })
  calls[0].cb({ coords: { latitude: 0, longitude: 0, accuracy: 0 } })
  assert.deepEqual(errors, [
    [2, true],
    [3, true],
  ])
  assert.deepEqual(fixes, [{ lat: 0, lng: 0, accuracy: 0 }])
  stop()
})
test('a point estimate expires at the provider boundary even with valid hourly data', () => {
  const current = {
    time: 900,
    interval: 900,
    ...Object.fromEntries(localFields.map((k) => [k, 0])),
  }
  assert.equal(currentWeather({ current }, 899999), null)
  assert.equal(currentWeather({ current }, 900000), current)
  assert.equal(currentWeather({ current }, 1800000), null)
  current.visibility = null
  assert.equal(currentWeather({ current }, 900000), null)
  const params = new URL(cityURL(moroccanPlaces[0])).searchParams
  assert.equal(params.get('current'), localFields.join(','))
})
