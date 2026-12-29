import test from 'node:test'
import assert from 'node:assert/strict'
import { NO_FILTER, faProvinces, filterFaPois, parseFaGeoJSON } from '../utils/faPoi.js'

const feature = (properties = {}, geometry = { type: 'Point', coordinates: [-6.86, 33.99] }) => ({
  type: 'Feature',
  properties: { nom: 'Site fictif', categorie: 'sante', source: 'Jeu de test', ...properties },
  geometry,
})
const parse = (...features) => parseFaGeoJSON({ type: 'FeatureCollection', features })

test('invalid FA entries are rejected with a reason', () => {
  const { pois, errors } = parse(
    feature(),
    feature({ nom: ' ' }),
    feature({ categorie: 'caserne' }),
    feature({ source: '' }),
    feature({ statut: 'toString' }),
    feature({}, { type: 'Point', coordinates: [33.99, -6.86] }),
    feature({}, undefined),
    null,
  )
  assert.equal(pois.length, 2) // geometry par défaut pour undefined
  assert.equal(errors.length, 6)
  assert.throws(() => parseFaGeoJSON({ type: 'Feature' }))
  assert.throws(() => parseFaGeoJSON(null))
  assert.equal(parse(feature({ source_url: 'javascript:alert(1)' })).pois[0].source_url, '')
})

test('a missing geometry is refused while an explicit null stays unlocated', () => {
  const bare = feature()
  delete bare.geometry
  assert.equal(parse(bare).errors.length, 1)
  assert.equal(parse(feature({}, null)).pois[0].lat, null)
})

test('the database key is kept for administration', () => {
  assert.equal(parse(feature({ pk: 7 })).pois[0].pk, 7)
  assert.equal('pk' in parse(feature({ pk: 'x' })).pois[0], false)
})

test('FA filters combine and search ignores accents', () => {
  const site = (nom, categorie, region, province) => feature({ nom, categorie, region, province }, null)
  const { pois } = parse(
    site('École fictive', 'formation', 'Souss-Massa', 'Province de Taroudant'),
    site('Site fictif B', 'social', 'Souss-Massa', 'Province de Chtouka-Ait Baha'),
    site('Site fictif C', 'social', 'Rabat-Salé-Kénitra', 'Préfecture de Rabat'),
  )
  const ids = (f) => filterFaPois(pois, { ...NO_FILTER, ...f }).map((p) => p.nom)
  assert.equal(ids({}).length, pois.length)
  assert.deepEqual(ids({ term: 'ECOLE' }), ['École fictive'])
  assert.deepEqual(ids({ categories: ['social'], province: 'Préfecture de Rabat' }), ['Site fictif C'])
  assert.deepEqual(faProvinces(pois, 'Souss-Massa'), ['Province de Chtouka-Ait Baha', 'Province de Taroudant'])
})
