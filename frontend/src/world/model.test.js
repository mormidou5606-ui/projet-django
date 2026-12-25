import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  wrap,
  trend,
  nodes,
  solar,
  fieldAt,
  checkWorld,
  refine,
} from './model.js'
const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url)))
const data = read('fallback.json')
test('84 sites, 120 hours and valid variables at every timestamp', () => {
  assert.equal(checkWorld(data), data)
  const copy = structuredClone(data)
  copy.rows[5].hourly.temperature_2m[9] = null
  assert.throws(() => checkWorld(copy))
  copy.rows.pop()
  assert.throws(() => checkWorld(copy))
})
test('world interpolation preserves samples and crosses the date line continuously', () => {
  const field = fieldAt(data.rows, 8, 'temperature_2m')
  for (const [i, point] of nodes.entries())
    assert.ok(
      Math.abs(field(...point)[0] - data.rows[i].hourly.temperature_2m[8]) <
        1e-6,
    )
  assert.equal(wrap(181), -179)
  assert.deepEqual(field(30, -180), field(30, 180))
  assert.equal(field(79, 45), null)
})
test('regional estimates override the coarse model only near the national grid', () => {
  const f = fieldAt(data.rows, 0, 'temperature_2m')
  const { rows } = read('../weather/snapshot.json')
  const local = refine(f, rows, 0, 'temperature_2m')
  assert.deepEqual(f(34, 130), local(34, 130))
  const p = rows[0]
  assert.ok(
    Math.abs(local(p.latitude, p.longitude)[0] - p.hourly.temperature_2m[0]) <
      0.01,
  )
  assert.equal(refine(f, rows, -1, 'temperature_2m'), f)
})
test('solstice illumination and opposite meridians', () => {
  const sun = solar(Date.UTC(2025, 5, 21, 12) / 1000)
  assert.ok(
    sun(23, 0) > 0.99 &&
      sun(0, 180) < -0.9 &&
      sun(80, 0) > 0 &&
      sun(-80, 0) < 0,
  )
})
test('decadal slopes retain sign and reject incomplete climate series', () => {
  assert.equal(trend([10, 11, 12]), 10)
  assert.equal(trend([3, 3, 3]), 0)
  assert.equal(trend([12, 11, 10]), -10)
  assert.equal(trend([0, null, 10]), null)
})
test('administrative coverage and environment extracts', () => {
  const features = read('data/communes.geojson').features
  assert.equal(new Set(features.map((f) => f.properties.code)).size, 1502)
  assert.equal(
    new Set(features.map((f) => f.properties.code.slice(0, 2))).size,
    12,
  )
  const points = read('data/places.json')
  assert.equal(points.filter((p) => p[2] === 'dam').length, 45)
  assert.equal(points.filter((p) => p[2] === 'valley').length, 53)
  assert.ok(
    points.every(
      (p) =>
        Number.isFinite(p[0]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90,
    ),
  )
  assert.equal(read('data/rivers.geojson').features.length, 4)
})

import { eventCounts } from './model.js'
test('public event totals count each identifier and primary category once', () => {
  const fire = { id: 'x', categories: [{ id: 'wildfires' }, { id: 'smoke' }] }
  assert.deepEqual(
    eventCounts([fire, fire, { id: 'y', categories: [{ id: 'floods' }] }]),
    [
      ['wildfires', 1],
      ['floods', 1],
    ],
  )
})

test('world index supports international fixes and all Moroccan second-level units', () => {
  const places = read('data/places.json')
  assert.equal(places.filter((p) => p[2] === 'province').length, 75)
  assert.ok(
    places.some(
      ([x, y, k]) =>
        k === 'city' && Math.abs(x - 2.35) < 0.05 && Math.abs(y - 48.86) < 0.05,
    ),
  )
  assert.ok(places.some((p) => p[4] === 'امزورن'))
})
