import test from 'node:test'
import assert from 'node:assert/strict'
import { statutUnite, unitesResponsables } from './unites.js'

const teams = [
  { id: 1, name: 'Unité fictive A', latitude: 30.4, longitude: -9.5 },
  { id: 2, name: 'Unité fictive sans position', latitude: null, longitude: null },
  { id: 3, name: 'Unité fictive sans mission', latitude: 31, longitude: -8 },
]
const missions = [
  { id: 10, unit_id: '1', status: 'planifiee' },
  { id: 11, unit_id: '1', status: 'en_cours' },
  { id: 12, unit_id: '2', status: 'validee' },
  { id: 13, unit_id: '99', status: 'validee' },
]

test('une unité par repère, seulement si elle a une mission visible et une position', () => {
  const unites = unitesResponsables(missions, teams)
  assert.deepEqual(unites.map((u) => [u.id, u.name, u.missions.length]), [['1', 'Unité fictive A', 2]])
  assert.equal(unites[0].missions[0], missions[0], 'mission partagée, non copiée')
  assert.deepEqual(unitesResponsables([], teams), [])
})

test('le repère prend le statut de la mission choisie, sinon le plus engagé', () => {
  const [unite] = unitesResponsables(missions, teams)
  assert.equal(statutUnite(unite, null), 'en_cours')
  assert.equal(statutUnite(unite, 10), 'planifiee')
  assert.equal(statutUnite(unite, 12), 'en_cours')
})
