import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ROSTER,
  FLEET,
  CATALOG,
  listMissions,
  getMission,
  updateMission,
  createMission,
  personnelAvailability,
  vehicleAvailability,
  materialAvailable,
  assignPersonnel,
  updatePersonnel,
  setChief,
  removePersonnel,
  assignVehicles,
  removeVehicle,
  saveMaterial,
  removeMaterial,
} from './missionsService.js'

const overlaps = (a, b) => a.start_at < b.end_at && b.start_at < a.end_at

// Mission vierge, éloignée dans le temps pour ne chevaucher aucune autre.
async function fresh(start = '2031-03-01T08:00', end = '2031-03-03T18:00', staff = 3) {
  return createMission(
    { title: 'Test affectations', type: 'appui', unit: ROSTER[0].unit, chief: 'X', staff, start_at: start, end_at: end, place: 'Agadir', vehicles: {}, equipment: [] },
    'Test',
  )
}

test('jeu de démonstration : aucune double affectation sur des missions qui se chevauchent', async () => {
  const active = (await listMissions()).filter((m) => m.status !== 'annulee')
  for (const a of active)
    for (const b of active) {
      if (a.id >= b.id || !overlaps(a, b)) continue
      const agents = new Set(a.personnel.map((p) => p.agent_id))
      assert.ok(!b.personnel.some((p) => agents.has(p.agent_id)), `${a.reference}/${b.reference} agent`)
      assert.ok(!b.vehicle_ids.some((v) => a.vehicle_ids.includes(v)), `${a.reference}/${b.reference} véhicule`)
    }
  for (const m of active) {
    assert.ok(!m.vehicle_ids.some((v) => FLEET[v - 1].maintenance), m.reference)
    if (m.chief_id) assert.ok(m.personnel.some((p) => p.agent_id === m.chief_id && p.role === 'Chef de mission'))
  }
})

test('personnel : ajout, doublon, effectif prévu, chef, fonction, retrait', async () => {
  const m = await fresh()
  let r = await assignPersonnel(m.id, [{ agent_id: 1, role: 'Agent' }, { agent_id: 2, role: 'Conducteur' }], 'Test')
  assert.equal(r.personnel.length, 2)
  assert.equal(r.history.at(-1).kind, 'affectation')
  assert.equal(personnelAvailability(m.id)[1].state, 'assigned')
  await assert.rejects(assignPersonnel(m.id, [{ agent_id: 1 }]), /déjà affecté/)
  await assert.rejects(assignPersonnel(m.id, [{ agent_id: 3 }, { agent_id: 3 }]), /plusieurs fois/)
  await assert.rejects(assignPersonnel(m.id, [{ agent_id: 3 }, { agent_id: 4 }]), /Effectif prévu dépassé/)
  r = await setChief(m.id, 2, 'Test')
  assert.equal(r.chief_id, 2)
  assert.equal(r.chief, `${ROSTER[1].grade} ${ROSTER[1].first_name} ${ROSTER[1].last_name}`)
  r = await setChief(m.id, 1, 'Test')
  assert.equal(r.personnel.find((p) => p.agent_id === 2).role, 'Adjoint au chef de mission')
  await assert.rejects(setChief(m.id, 50), /affecté/)
  r = await updatePersonnel(m.id, 1, 'Infirmier', 'Test')
  assert.equal(r.chief_id, null)
  r = await removePersonnel(m.id, 2, 'Test')
  assert.deepEqual(r.personnel.map((p) => p.agent_id), [1])
})

test('disponibilité : agent et véhicule occupés sur une mission qui chevauche', async () => {
  const a = await fresh('2031-05-01T08:00', '2031-05-05T18:00')
  const b = await fresh('2031-05-04T08:00', '2031-05-06T18:00')
  const c = await fresh('2031-05-06T18:00', '2031-05-08T18:00')
  await assignPersonnel(a.id, [{ agent_id: 7 }])
  await assignVehicles(a.id, [3])
  assert.equal(personnelAvailability(b.id)[7].state, 'busy')
  await assert.rejects(assignPersonnel(b.id, [{ agent_id: 7 }]), /indisponible/)
  await assert.rejects(assignVehicles(b.id, [3]), /indisponible/)
  assert.equal(personnelAvailability(c.id)[7].state, 'free') // pas de chevauchement
  const broken = FLEET.find((v) => v.maintenance)
  assert.equal(vehicleAvailability(c.id)[broken.id].state, 'maintenance')
  await assert.rejects(assignVehicles(c.id, [broken.id]), /maintenance/)
  await assert.rejects(assignVehicles(a.id, [3]), /déjà affecté/)
  const r = await removeVehicle(a.id, 3)
  assert.deepEqual(r.vehicle_ids, [])
  assert.equal(vehicleAvailability(b.id)[3].state, 'free')
})

test('matériel : quantités, stock sur la période, modification, retrait', async () => {
  const drone = CATALOG.find((c) => c.name === 'Drone de surveillance')
  const a = await fresh('2031-07-01T08:00', '2031-07-03T18:00')
  const b = await fresh('2031-07-02T08:00', '2031-07-04T18:00')
  await assert.rejects(saveMaterial(a.id, { item_id: drone.id, planned: 2, assigned: 3, condition: 'bon' }), /dépasse/)
  await assert.rejects(saveMaterial(a.id, { item_id: drone.id, planned: 1.5, assigned: 0, condition: 'bon' }), /entier/)
  await assert.rejects(saveMaterial(a.id, { item_id: drone.id, planned: 20, assigned: 20, condition: 'bon' }), /Stock insuffisant/)
  let r = await saveMaterial(a.id, { item_id: drone.id, planned: 6, assigned: 5, condition: 'bon' })
  assert.deepEqual(r.materials, [{ item_id: drone.id, planned: 6, assigned: 5, condition: 'bon' }])
  assert.equal(materialAvailable(b.id, drone.id), drone.stock - 5)
  await assert.rejects(saveMaterial(b.id, { item_id: drone.id, planned: 4, assigned: 4, condition: 'bon' }), /Stock insuffisant/)
  r = await saveMaterial(a.id, { item_id: drone.id, planned: '6', assigned: '6', condition: 'a_verifier' })
  assert.equal(r.materials.length, 1)
  assert.equal(r.materials[0].condition, 'a_verifier')
  assert.match(r.history.at(-1).detail, /Matériel modifié/)
  r = await removeMaterial(a.id, drone.id)
  assert.equal(r.materials.length, 0)
})

test('mission clôturée : affectations verrouillées ; édition ne touche pas aux affectations', async () => {
  const closed = (await listMissions()).find((m) => m.status === 'terminee')
  await assert.rejects(assignPersonnel(closed.id, [{ agent_id: 100 }]), /clôturée/)
  await assert.rejects(removeVehicle(closed.id, closed.vehicle_ids[0]), /clôturée/)
  await assert.rejects(saveMaterial(closed.id, { item_id: 1, planned: 1, assigned: 0, condition: 'bon' }), /clôturée/)
  const m = await fresh()
  await assignPersonnel(m.id, [{ agent_id: 5 }])
  await setChief(m.id, 5)
  const cur = await getMission(m.id)
  let r = await updateMission(m.id, { ...cur, personnel: [], place: 'Tiznit' }, 'Test')
  assert.equal(r.personnel.length, 1)
  assert.equal(r.chief_id, 5)
  r = await updateMission(m.id, { ...r, chief: 'Autre chef' }, 'Test')
  assert.equal(r.chief_id, null)
  assert.equal(r.personnel[0].role, 'Adjoint au chef de mission')
})
