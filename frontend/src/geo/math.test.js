import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  measure,
  coords,
  pixel,
  contains,
  elevation,
  annual,
  infer,
} from './math.js'
const json = (name) =>
  JSON.parse(readFileSync(new URL('./data/' + name + '.json', import.meta.url)))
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
  const b = readFileSync(new URL('./data/atlas.bin', import.meta.url))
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
test('Station series, vegetation, administrative coverage', () => {
  const sites = json('climate')
  assert.equal(sites.length, 12)
  for (const site of sites)
    for (const year of [2024, 2025])
      assert.ok(annual(site, year).every(Number.isFinite))
  const changes = Object.values(json('vegetation'))
  assert.equal(changes.length, 12)
  assert.ok(
    changes.every(
      ([a, b, n, count]) =>
        a >= 0 && a <= 1 && b >= 0 && b <= 1 && n > 0 && n <= count,
    ),
  )
  assert.equal(json('provinces').features.length, 75)
})
test('GeoAI multilingual retrieval and refusal of unknown subjects', () => {
  const model = json('intents')
  for (const [text, topic] of [
    ['Quelle est l’altitude moyenne de cette région ?', 'height'],
    ['Affiche les statistiques historiques des inondations', 'flood'],
    ['Compare les précipitations de deux régions', 'rain'],
    ['Explique les caractéristiques topographiques de cette zone', 'terrain'],
    ['Génère une synthèse environnementale régionale', 'summary'],
    ['Affiche les tendances des températures', 'temp'],
    ['قارن التساقطات بين جهتين', 'rain'],
    ['vegetation change', 'ndvi'],
    ['unrelated xyz123', 'unknown'],
  ])
    assert.equal(infer(text, model), topic)
})
