import test from 'node:test'
import assert from 'node:assert/strict'
import { getMission, updateMission, changedFields, listMissions } from './missionsService.js'
import { validateStep } from './missionValidation.js'

test('détails fictifs complets et cohérents', async () => {
  for (const m of await listMissions()) {
    assert.ok(m.region && m.province && m.commune && m.objective && m.order_file, m.reference)
    assert.ok(m.start_at < m.end_at, m.reference)
    assert.equal(m.history[0].kind, 'creation')
    if (m.status === 'planifiee') assert.equal(m.report, null)
    if (m.status === 'terminee') assert.ok(m.report.result)
    if (m.status === 'annulee') assert.equal(m.personnel.length, 0)
    assert.ok(m.personnel.length <= m.staff, m.reference)
  }
  assert.equal(await getMission(9999), null)
})

test('modification : champs mis à jour, historique et dérivés', async () => {
  const before = await getMission(19)
  const m = await updateMission(19, { ...before, staff: '75', place: 'Tizi n’Tichka', vehicles: { tout_terrain: 10 } }, 'Mehdi')
  assert.equal(m.reference, before.reference)
  assert.equal(m.status, before.status)
  assert.equal(m.staff, 75)
  assert.equal(m.location, 'Tizi n’Tichka')
  const last = m.history.at(-1)
  assert.equal(last.kind, 'modification')
  assert.equal(last.by, 'Mehdi')
  assert.match(last.detail, /lieu, effectif prévu, véhicules/)
  assert.equal((await getMission(19)).staff, 75)
  const again = await updateMission(19, await getMission(19), 'Mehdi')
  assert.equal(again.history.length, m.history.length)
  assert.deepEqual(changedFields(before, before), [])
})

test('édition : un début déjà passé et inchangé reste valide', async () => {
  const m = await getMission(14)
  const now = new Date('2026-12-24T10:00')
  assert.deepEqual(validateStep(2, m, now, m), {})
  assert.equal(validateStep(2, { ...m, start_at: '2026-12-21T08:00' }, now, m).start_at, 'past')
})
