import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  measure,
  coords,
  pixel,
  contains,
  elevation,
} from '../utils/geo.js'
test('Spherical distance and area are order independent', () => {
  const polygon = [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 0],
  ]
  assert.ok(Math.abs(measure(polygon.slice(0, 2)) - 111.195) < 0.01)
  assert.ok(Math.abs(measure(polygon, true) - 12363.68) < 1)
  assert.equal(measure(polygon, true), measure(polygon.reverse(), true))
  assert.equal(measure([], true), 0)
})
test('Mercator registration and actual atlas', () => {
  const b = readFileSync(new URL('../data/atlas.bin', import.meta.url))
  const grid = new Int16Array(b.buffer, b.byteOffset, b.length / 2)
  assert.equal(grid.length, 1792 ** 2)
  const point = [31.06, -7.91]
  assert.ok(measure([point, coords(...pixel(point))]) < 1e-6)
  assert.ok(elevation(grid, point) > 3000)
  assert.equal(elevation(grid, [0, 0]), null)
})
test('Multipolygon holes', () => {
  const shape = {
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [0, 0],
          [0, 10],
          [10, 10],
          [10, 0],
        ],
        [
          [1, 1],
          [1, 2],
          [2, 2],
          [2, 1],
        ],
      ],
    ],
  }
  assert.ok(contains(shape, [4, 4]))
  assert.ok(!contains(shape, [1.5, 1.5]))
})
test('Administrative coverage', () => {
  const provinces = JSON.parse(readFileSync(new URL('../data/provinces.json', import.meta.url)))
  assert.equal(provinces.features.length, 75)
})
