import test from 'node:test'
import assert from 'node:assert/strict'
import { listMissions, filterMissions, missionStats, deleteMission } from './missionsService.js'

const none = { term: '', type: '', status: '', unit: '', from: '', to: '' }

test('missions fictives cohérentes', async () => {
  const rows = await listMissions()
  assert.equal(rows.length, 30)
  assert.equal(new Set(rows.map((m) => m.reference)).size, rows.length)
  for (const m of rows) assert.ok(m.start_date <= m.end_date, m.reference)
})

test('recherche par référence ou intitulé, sans accents', async () => {
  const rows = await listMissions()
  assert.deepEqual(filterMissions(rows, { ...none, term: 'fa-2026-040' }).map((m) => m.reference), ['FA-2026-040'])
  assert.ok(filterMissions(rows, { ...none, term: 'securisation' }).length >= 5)
})

test('filtres type, statut, unité et période se combinent', async () => {
  const rows = await listMissions()
  const r = filterMissions(rows, { ...none, type: 'escorte', status: 'planifiee' })
  assert.ok(r.length && r.every((m) => m.type === 'escorte' && m.status === 'planifiee'))
  const unit = rows[0].unit
  assert.ok(filterMissions(rows, { ...none, unit }).every((m) => m.unit === unit))
  const p = filterMissions(rows, { ...none, from: '2027-01-01', to: '2027-01-31' })
  assert.ok(p.length && p.every((m) => m.end_date >= '2027-01-01' && m.start_date <= '2027-01-31'))
})

test('KPI et suppression', async () => {
  const before = missionStats(await listMissions())
  assert.equal(before.total, 30)
  assert.equal(before.preparation + before.en_cours + before.terminee + 2, before.total) // + 2 annulées
  assert.equal(before.a_valider, 3) // 2 missions en attente + 1 compte rendu soumis
  await deleteMission(1)
  assert.equal(missionStats(await listMissions()).total, 29)
})
