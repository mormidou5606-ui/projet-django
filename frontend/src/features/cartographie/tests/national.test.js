import test from 'node:test'
import assert from 'node:assert/strict'
import { morocco, nationalQuakes } from '../utils/national.js'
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
