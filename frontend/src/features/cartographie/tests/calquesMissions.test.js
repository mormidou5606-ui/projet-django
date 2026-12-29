import assert from 'node:assert/strict'
import test from 'node:test'
import { reperes, zonesMissions } from '../utils/calquesMissions.js'
import { distanceKm } from '../utils/geo.js'

const mission = (id, plus) => ({ id, reference: `M-${id}`, title: 'Patrouille', type: 'patrouille_rurale', status: 'en_cours', zone: [], elements: [], pos: { lat: 34, lng: -6.8 }, ...plus })
const montrer = { missions: true, poi: false, fa: true, elements: true }

test('une position approximative ne reçoit aucune zone', () => {
  const { features } = zonesMissions([mission(1), mission(2, { pos: { lat: 34, lng: -6, approximate: true } }), mission(3, { pos: null })])
  assert.equal(features.length, 1)
})

test('la zone tracée est fermée et la mission choisie ressort', () => {
  const zone = [[-6, 34], [-6, 35], [-5, 35]]
  const tracee = mission(1, { zone })
  const [une, autre] = zonesMissions([tracee, mission(2)], tracee).features
  assert.deepEqual(une.geometry.coordinates, [[...zone, zone[0]]])
  assert.ok(une.properties.opacite > autre.properties.opacite)
})

test("une unité mise en avant estompe les autres repères, et les sites archivés n'apparaissent pas", () => {
  const [a, b] = [mission(1), mission(2)]
  const unite = { id: 9, name: 'Unité', lat: 34, lng: -6, missions: [a] }
  const sites = [{ id: 5, nom: 'Site', categorie: 'unite', lat: 33, lng: -7 }]
  const base = { visible: montrer, listed: [a, b], unites: [unite], unite, focus: 1, marks: [], faShown: sites }
  const etat = Object.fromEntries(reperes({ ...base, faArchives: false }).map((k) => [k.id, k.dim]))
  assert.deepEqual(etat, { u9: false, m1: false, m2: true, fa5: true })
  assert.ok(!reperes({ ...base, faArchives: true }).some((k) => k.id === 'fa5'))
})

test('distance Rabat - Casablanca', () => {
  assert.ok(Math.abs(distanceKm([{ lat: 34.02, lng: -6.84 }, { lat: 33.57, lng: -7.59 }]) - 85) < 3)
  assert.equal(distanceKm([]), 0)
})
