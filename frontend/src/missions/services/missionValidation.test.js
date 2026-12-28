import test from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY_MISSION, validateReport, validateStep, firstInvalidStep } from './missionValidation.js'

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
  unit_id: '12',
  chief: 'Commandant A. Benali',
  staff: '250',
  order_file: file('om.pdf', 'application/pdf'),
}

test('champs obligatoires par étape', () => {
  assert.deepEqual(Object.keys(validateStep(0, EMPTY_MISSION, now)).sort(), ['authority', 'objective', 'order_ref', 'priority', 'title', 'type'])
  assert.deepEqual(Object.keys(validateStep(1, EMPTY_MISSION, now)).sort(), ['chief', 'commune', 'place', 'province', 'region', 'staff', 'unit_id'])
  assert.equal(validateStep(4, EMPTY_MISSION, now).order_file, 'required')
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
  assert.equal(validateStep(1, { ...valid, staff: '0' }, now).staff, 'staff_range')
  assert.equal(validateStep(1, { ...valid, staff: '12.5' }, now).staff, 'staff_range')
  assert.equal(validateStep(3, { ...valid, vehicles: { ambulance: '-1' } }, now).vehicles, 'vehicle_range')
  assert.equal(validateStep(4, { ...valid, order_file: file('om.docx', 'application/msword') }, now).order_file, 'file_type')
  assert.equal(validateStep(4, { ...valid, order_file: file('om.pdf', 'application/pdf', 11 * 1048576) }, now).order_file, 'file_size')
})

test('pièces jointes : mêmes formats que le serveur', () => {
  assert.equal(validateStep(4, { ...valid, attachments: [file('x.docx', 'application/msword')] }, now).attachments, 'file_type')
  assert.deepEqual(validateStep(4, { ...valid, attachments: [file('x.png', 'image/png')] }, now), {})
  // Mission existante sans ordre de mission : modifiable, le serveur l'exige à la soumission.
  assert.deepEqual(validateStep(4, { ...valid, order_file: null }, now, { order_file: null }), {})
})

test('fondement : autorisation de l’art. 21, urgence immédiate et site protégé', () => {
  const general = { ...valid, fondement_emploi: 'intervention_generale' }
  assert.deepEqual(Object.keys(validateStep(0, general, now)).sort(), ['authorization_ref', 'delegate'])
  assert.deepEqual(validateStep(0, { ...general, authorization_ref: 'REF-1', delegate: 'ministre' }, now), {})
  // Sans accès au volet sensible, la référence déjà enregistrée n'est pas redemandée.
  assert.deepEqual(validateStep(0, general, now, { ...general, access: { sensitive: false } }), {})
  const past = { ...valid, start_at: '2026-12-24T09:00', end_at: '2026-12-25T09:00' }
  assert.equal(validateStep(2, past, now).start_at, 'past')
  assert.deepEqual(validateStep(2, { ...past, fondement_emploi: 'urgence_gouverneur' }, now), {})
  assert.equal(validateStep(1, valid, now, null, true).site_id, 'required')
  assert.deepEqual(validateStep(1, { ...valid, site_id: '3' }, now, null, true), {})
})

test('position facultative, mais complète', () => {
  assert.equal(validateStep(1, { ...valid, latitude: 30 }, now).latitude, 'both_coordinates')
  assert.equal(validateStep(1, { ...valid, latitude: 95, longitude: 0 }, now).latitude, 'bad_coordinates')
  assert.deepEqual(validateStep(1, { ...valid, latitude: 0, longitude: 0 }, now), {})
})

test('édition : un début déjà passé et inchangé reste valide', () => {
  const m = { ...valid, start_at: '2026-12-20T08:00', end_at: '2026-12-30T08:00' }
  assert.deepEqual(validateStep(2, m, now, m), {})
  assert.equal(validateStep(2, { ...m, start_at: '2026-12-21T08:00' }, now, m).start_at, 'past')
  assert.equal(validateStep(1, { ...m, staff: '2' }, now, { ...m, personnel: [1, 2, 3] }).staff, 'staff_below_assigned')
})

test('zone tracée : facultative, trois points au moins, sans croisement', () => {
  const check = (zone) => validateStep(1, { ...valid, zone }, now).zone
  const carre = [[0, 0], [2, 0], [2, 2], [0, 2]]
  assert.equal(check([]), undefined)
  assert.equal(check(carre.slice(0, 2)), 'zone_incomplete')
  assert.equal(check(carre.slice(0, 3)), undefined)
  assert.equal(check(carre), undefined)
  assert.equal(check([carre[0], carre[2], carre[1], carre[3]]), 'zone_crossed')
})

test('compte rendu : brouillon souple, soumission complète', () => {
  const mission = { start_at: '2026-12-24T08:00', started_at: '2026-12-24T09:00' }
  const at = '2026-12-24T12:00'
  const check = (r, full = true) => validateReport(r, mission, at, full)
  const report = {
    actual_end_at: '2026-12-24T11:00',
    result: 'Mission accomplie, convoi livré.',
    objectives: 'atteints',
    observations: 'Bonne coordination avec les autorités.',
    incidents: [{ at: '2026-12-24T10:00', level: 'faible', text: 'Crevaison.' }],
    attachments: [file('cr.pdf', 'application/pdf')],
  }
  assert.deepEqual(check(report), {})
  assert.deepEqual(check({ result: 'En cours' }, false), {})
  assert.deepEqual(Object.keys(check({ result: 'court' })).sort(), ['actual_end_at', 'objectives', 'observations', 'result'])
  assert.equal(check({ ...report, actual_end_at: '2026-12-24T08:30' }).actual_end_at, 'end_before_start')
  assert.equal(check({ ...report, actual_end_at: '2026-12-24T13:00' }).actual_end_at, 'end_future')
  assert.equal(check({ ...report, objectives: 'partiels' }).objectives_detail, 'required')
  assert.equal(check({ ...report, incidents: [{ at: '2026-12-24T08:00', level: 'faible', text: 'x' }] }).incidents, 'incident_0')
  assert.equal(check({ ...report, attachments: [file('x.exe', 'application/x-msdownload')] }).attachments, 'file_type')
})
