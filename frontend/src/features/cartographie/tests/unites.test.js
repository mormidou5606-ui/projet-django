import test from 'node:test'
import assert from 'node:assert/strict'
import { couper, elever, liaisons, statutUnite, unitesResponsables } from '../utils/unites.js'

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

test('un trait par mission placée, les autres atténués quand une mission est choisie', () => {
  const placees = missions.map((m) => ({ ...m, pos: m.id === 11 ? { lat: 30.2, lng: -8.8 } : null }))
  const unites = unitesResponsables(placees, teams)
  const [trait, ...reste] = liaisons(unites, { en_cours: '#d8783e' }).features
  assert.equal(reste.length, 0)
  const points = trait.geometry.coordinates
  assert.deepEqual([points[0], points.at(-1)], [[-9.5, 30.4], [-8.8, 30.2]])
  assert.ok(points[16][1] > 30.3 + 0.05, 'courbe bombée vers le nord')
  assert.equal(trait.properties.couleur, '#d8783e')
  const opacite = (choisie) => liaisons(unites, {}, choisie).features[0].properties.opacite
  assert.ok(opacite(placees[1]) > opacite(placees[0]))
})

test('le repère prend le statut de la mission choisie, sinon le plus engagé', () => {
  const [unite] = unitesResponsables(missions, teams)
  assert.equal(statutUnite(unite, null), 'en_cours')
  assert.equal(statutUnite(unite, 10), 'planifiee')
  assert.equal(statutUnite(unite, 12), 'en_cours')
})

test('vue 3D : arc vertical au quart de la distance, posé à ses deux extrémités', () => {
  const arc = elever([0, 0], [2, 0], 1000, 10, 30)
  assert.deepEqual([arc[0], arc.at(-1)], [[0, 0, 10], [2, 0, 30]])
  assert.equal(arc[16][2], 270)
  assert.ok(arc.every((p) => Math.abs(p[1]) < 1e-9), 'vu de côté : aucun écart latéral')
})

test('vue 3D : vu dans son axe, l’arc se penche pour rester visible', () => {
  const ecart = (b, cap) => elever([0, 0], b, 1000, 0, 0, cap)[16]
  assert.ok(ecart([0, 2], 0)[0] > 0.3)
  assert.ok(ecart([0, -2], 0)[0] > 0.3)
  assert.ok(Math.abs(ecart([0, 2], 90)[0]) < 1e-9, 'carte tournée : de nouveau vertical')
})

test('vue 3D : de près, l’arc rejoint l’agent si les éléments 3D sont affichés', () => {
  const mission = { id: 1, unit_id: '1', status: 'en_cours', pos: { lat: 30.2, lng: -8.8 }, elements: [{ latitude: 30.21, longitude: -8.81 }] }
  const agent = (modeles) => liaisons(unitesResponsables([mission], teams), {}, null, modeles).features[0].properties.agent
  assert.deepEqual(agent(true), [-8.81, 30.21])
  assert.equal(agent(false), null)
})

test('vue 3D : seule la partie à l’écran est tracée', () => {
  const [a, b] = [[0, 0, 1], [0.5, 0, 1]]
  assert.deepEqual(couper(a, b), [a, b])
  assert.equal(couper([5, 0, 1], [9, 0, 1]), null)
  assert.equal(couper([0, 0, -1], [1, 0, -2]), null, 'derrière l’observateur')
  const [, loin] = couper(a, [1e7, 0, 1])
  assert.ok(Math.abs(loin[0] / loin[2] - 1.1) < 1e-6)
  const [, derriere] = couper(a, [1, 0, -1])
  assert.ok(derriere[2] > 0 && Math.abs(derriere[0] / derriere[2]) <= 1.1 + 1e-6)
})
