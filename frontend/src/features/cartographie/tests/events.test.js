import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { eventCounts, wrap } from '../utils/events.js'
const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url)))
test('longitudes wrap across the date line', () => {
  assert.equal(wrap(181), -179)
  assert.equal(wrap(-9), -9)
})
test('administrative coverage and environment extracts', () => {
  const features = read('../data/communes.geojson').features
  assert.equal(new Set(features.map((f) => f.properties.code)).size, 1502)
  assert.equal(
    new Set(features.map((f) => f.properties.code.slice(0, 2))).size,
    12,
  )
  const points = read('../data/places.json')
  assert.equal(points.filter((p) => p[2] === 'dam').length, 45)
  assert.equal(points.filter((p) => p[2] === 'valley').length, 53)
  assert.ok(
    points.every(
      (p) =>
        Number.isFinite(p[0]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90,
    ),
  )
  assert.equal(read('../data/rivers.geojson').features.length, 4)
})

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
  const places = read('../data/places.json')
  assert.equal(places.filter((p) => p[2] === 'province').length, 75)
  assert.ok(
    places.some(
      ([x, y, k]) =>
        k === 'city' && Math.abs(x - 2.35) < 0.05 && Math.abs(y - 48.86) < 0.05,
    ),
  )
  assert.ok(places.some((p) => p[4] === 'امزورن'))
})
