import test from 'node:test'
import assert from 'node:assert/strict'
import {
  morocco,
  nationalQuakes,
  climateStat,
  affected,
  forests,
} from './national.js'
import climate from './geo/data/climate.json' with { type: 'json' }
test('only Moroccan point events survive the national filter', () => {
  const points = [[-7.59, 33.57], [2.35, 48.85], [0, 0], [-4, 36.9], null]
  assert.deepEqual(points.map(morocco), [true, false, false, false, false])
  const feed = {
    features: points.map((coordinates) => ({
      geometry: { type: 'Point', coordinates },
      properties: { type: 'earthquake', mag: 5 },
    })),
  }
  assert.equal(nationalQuakes(feed).features.length, 1)
  assert.equal(feed.features.length, 5)
})
test('each regional series has two full years and missing months are not zeroes', () => {
  assert.equal(climate.length, 12)
  for (const row of climate)
    for (const y of [2024, 2025]) assert.ok(climateStat(row.months, y, 0))
  assert.equal(climateStat({}, 2025, 1), null)
  assert.equal(
    affected.reduce((a, b) => a + (b ?? 0), 0),
    169,
  )
  assert.equal(affected.filter((n) => n !== null).length, 4)
  assert.deepEqual(
    forests.map((f) => f.total),
    [382, 418],
  )
})

import { review } from './national.js'
test('register check identifies duplicates, incomplete locations, impossible dates and negative areas', () => {
  const row = {
    name: 'A',
    start_date: '2026-07-10',
    latitude: 33.57,
    longitude: -7.59,
  }
  const issues = review([
    { ...row, id: 1 },
    { ...row, id: 2, end_date: '2026-07-09', area_ha: -1 },
    { id: 3 },
  ])
  assert.deepEqual(issues, {
    location: [3],
    dates: [2],
    area: [2],
    duplicate: [2],
  })
})
