import test from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY_MISSION, validateStep, firstInvalidStep } from './missionValidation.js'
import { createMission, listMissions } from './missionsService.js'

const now = new Date('2026-12-24T10:00')
const file = (name, type, size = 1000) => ({ name, type, size })
const valid = {
  ...EMPTY_MISSION,
  title: 'Sécurisation du stade',
  type: 'securisation_evenement',
  objective: 'Assurer la sécurité des supporters.',
  priority: 'haute',
  authority: 'Wali de la région',
  order_ref: 'OM-2027/0001',
  region: 'MA-04',
  province: '04.441',
  commune: 'Rabat',
  place: 'Complexe Moulay Abdellah',
  start_at: '2027-01-10T08:00',
  end_at: '2027-01-10T23:00',
  unit: "1er Groupe d'Intervention Rapide — Rabat",
  chief: 'Commandant A. Benali',
  staff: '250',
  order_file: file('om.pdf', 'application/pdf'),
}

test('champs obligatoires par étape', () => {
  assert.deepEqual(Object.keys(validateStep(0, EMPTY_MISSION, now)).sort(), ['authority', 'objective', 'order_ref', 'priority', 'title', 'type'])
  assert.deepEqual(Object.keys(validateStep(1, EMPTY_MISSION, now)).sort(), ['commune', 'place', 'province', 'region'])
  assert.equal(validateStep(5, EMPTY_MISSION, now).order_file, 'required')
  assert.equal(firstInvalidStep(EMPTY_MISSION, now), 0)
  assert.equal(firstInvalidStep(valid, now), -1)
})

test('cohérence des dates', () => {
  assert.equal(validateStep(2, { ...valid, start_at: '2026-12-01T08:00' }, now).start_at, 'past')
  assert.equal(validateStep(2, { ...valid, end_at: '2027-01-10T07:00' }, now).end_at, 'before_start')
  assert.equal(validateStep(2, { ...valid, end_at: valid.start_at }, now).end_at, 'before_start')
  assert.equal(validateStep(2, { ...valid, end_at: '2028-03-01T08:00' }, now).end_at, 'too_long')
  assert.deepEqual(validateStep(2, valid, now), {})
})

test('effectif, véhicules et fichiers', () => {
  assert.equal(validateStep(3, { ...valid, staff: '0' }, now).staff, 'staff_range')
  assert.equal(validateStep(3, { ...valid, staff: '12.5' }, now).staff, 'staff_range')
  assert.equal(validateStep(4, { ...valid, vehicles: { ambulance: '-1' } }, now).vehicles, 'vehicle_range')
  assert.equal(validateStep(5, { ...valid, order_file: file('om.docx', 'application/msword') }, now).order_file, 'file_type')
  assert.equal(validateStep(5, { ...valid, order_file: file('om.pdf', 'application/pdf', 11 * 1048576) }, now).order_file, 'file_size')
})

test('création : en tête du tableau, statut planifiée', async () => {
  const before = (await listMissions()).length
  const m = await createMission({ ...valid, order_file: 'om.pdf', attachments: [] })
  const rows = await listMissions()
  assert.equal(rows.length, before + 1)
  assert.equal(rows[0].reference, m.reference)
  assert.match(m.reference, /^FA-2027-\d{3}$/)
  assert.equal(m.status, 'planifiee')
  assert.equal(m.start_date, '2027-01-10')
  assert.equal(m.location, 'Complexe Moulay Abdellah')
  assert.equal(m.staff, 250)
})
