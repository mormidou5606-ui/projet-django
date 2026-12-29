import test from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY_MISSION, STEP_FIELDS, validateReport, validateStep, firstInvalidStep } from '../services/missionValidation.js'

const now = new Date('2026-12-24T10:00')
const file = (name, type, size = 1000) => ({ name, type, size })
const valid = {
  ...EMPTY_MISSION,
  title: 'Sécurisation du stade',
  type: 'maintien_ordre',
  objective: 'Assurer la sécurité des supporters.',
  authority: 'Wali de la région',
  order_ref: 'OM-2027/0001',
  region: 'MA-04',
  province: '04.441',
  commune: 'Rabat',
  start_at: '2027-01-10T08:00',
  end_at: '2027-01-10T23:00',
  unit_id: '12',
  order_file: file('om.pdf', 'application/pdf'),
}

test('champs obligatoires par étape', () => {
  assert.equal(STEP_FIELDS.length, 3)
  assert.deepEqual(STEP_FIELDS.flat().sort(), Object.keys(EMPTY_MISSION).sort())
  assert.deepEqual(Object.keys(validateStep(0, EMPTY_MISSION, now)).sort(), ['authority', 'objective', 'title', 'type'])
  assert.deepEqual(Object.keys(validateStep(1, EMPTY_MISSION, now)).sort(), ['commune', 'province', 'region', 'unit_id'])
  assert.deepEqual(Object.keys(validateStep(2, EMPTY_MISSION, now)).sort(), ['end_at', 'order_file', 'order_ref', 'start_at'])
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

test('ordre de mission : format et taille', () => {
  assert.equal(validateStep(2, { ...valid, order_file: file('om.docx', 'application/msword') }, now).order_file, 'file_type')
  assert.equal(validateStep(2, { ...valid, order_file: file('om.pdf', 'application/pdf', 11 * 1048576) }, now).order_file, 'file_size')
})

test('pièces jointes : mêmes formats que le serveur', () => {
  assert.equal(validateStep(2, { ...valid, attachments: [file('x.docx', 'application/msword')] }, now).attachments, 'file_type')
  assert.deepEqual(validateStep(2, { ...valid, attachments: [file('x.png', 'image/png')] }, now), {})
  // Mission existante sans ordre de mission : modifiable, le serveur l'exige à la soumission.
  assert.deepEqual(validateStep(2, { ...valid, order_file: null }, now, { order_file: null }), {})
})

test('urgence déjà enregistrée : début immédiat', () => {
  const past = { ...valid, start_at: '2026-12-24T09:00', end_at: '2026-12-25T09:00' }
  assert.equal(validateStep(2, past, now).start_at, 'past')
  assert.deepEqual(validateStep(2, past, now, { fondement_emploi: 'urgence_gouverneur' }), {})
})

test('édition : un début déjà passé et inchangé reste valide', () => {
  const m = { ...valid, start_at: '2026-12-20T08:00', end_at: '2026-12-30T08:00' }
  assert.deepEqual(validateStep(2, m, now, m), {})
  assert.equal(validateStep(2, { ...m, start_at: '2026-12-21T08:00' }, now, m).start_at, 'past')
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
