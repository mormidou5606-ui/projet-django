import test from 'node:test'
import assert from 'node:assert/strict'
import { localInput, saveInstant } from '../utils/dates.js'
import { startPage } from '../utils/startPage.js'
import { orderRows, matches, tableValue } from '../utils/table.js'
test('login only honors known application routes', () => {
  for (const value of [
    'https://invalid.example',
    '//x',
    'constructor',
    null,
    '/admin',
  ])
    assert.equal(startPage(value), '/')
  assert.equal(startPage('/globe'), '/globe')
})
test('filter accepts accents, Arabic diacritics and separate terms', () => {
  assert.ok(matches('Équipe 14 Kénitra', 'kenitra equipe'))
  assert.ok(matches('مَرّاكـش', 'مراكش'))
  assert.ok(matches('en_cours', 'en cours'))
  assert.ok(!matches('Fès', 'Rabat'))
  assert.equal(
    tableValue({ profile: { role: 'user', phone: 'private' } }, 'profile'),
    'user',
  )
})
test('column sort is stable, keeps missing data at the end and leaves original intact', () => {
  const rows = [
    { id: 1, name: 'B 12' },
    { id: 2, name: 'B 2' },
    { id: 3, name: null },
    { id: 4, name: 'B 2' },
  ]
  assert.deepEqual(
    orderRows(rows, 'name', false, 'fr').map((r) => r.id),
    [2, 4, 1, 3],
  )
  assert.deepEqual(
    orderRows(rows, 'name', true, 'fr').map((r) => r.id),
    [1, 2, 4, 3],
  )
  assert.deepEqual(
    orderRows(rows, null, false, 'fr').map((r) => r.id),
    [1, 2, 3, 4],
  )
})
test('local editing preserves seconds and UTC instant of unchanged fields', () => {
  for (const original of [
    '2026-07-04T22:41:50.123Z',
    '2026-02-01T01:20:13+02:00',
  ]) {
    const value = localInput(original)
    assert.equal(+value.slice(11, 13), new Date(original).getHours())
    assert.equal(saveInstant(value, original), original)
    assert.equal(localInput(saveInstant(value)), value)
  }
  assert.equal(saveInstant('', null), null)
})
