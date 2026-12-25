import test from 'node:test'
import assert from 'node:assert/strict'
import {
  listMissions,
  getMission,
  createMission,
  statusActions,
  actionBlocker,
  changeStatus,
  assignPersonnel,
  setChief,
  saveReportDraft,
  submitReport,
  reviewReport,
  reportEditable,
  missionStats,
  deleteMission,
  ROSTER,
  personnelAvailability,
} from './missionsService.js'
import { can, missionRole } from './missionPermissions.js'

const chef = { name: 'Commandant Test', role: 'commandement' }
const op = { name: 'Opérateur Test', role: 'operateur' }
const pad = (n) => String(n).padStart(2, '0')
const stamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
const ago = (h) => stamp(new Date(Date.now() - h * 3600000))

const fresh = (start = ago(48), end = stamp(new Date(Date.now() + 48 * 3600000))) =>
  createMission({ title: 'Workflow', type: 'escorte', unit: ROSTER[96].unit, chief: 'X', staff: 4, start_at: start, end_at: end, place: 'Tata', vehicles: {}, equipment: [] }, 'Test')

const fullReport = {
  actual_end_at: ago(0),
  result: 'Mission accomplie, convoi livré.',
  objectives: 'atteints',
  objectives_detail: '',
  incidents: [{ at: ago(0), level: 'faible', text: 'Crevaison.' }],
  observations: 'Bonne coordination avec les autorités.',
  recommendations: '',
  attachments: [{ name: 'cr.pdf', type: 'application/pdf', size: 1000 }],
}

test('rôles : opérateur sans validation, clôture, annulation ni suppression', () => {
  assert.equal(missionRole({ profile: { role: 'admin' } }), 'commandement')
  assert.equal(missionRole({ profile: { role: 'user' } }), 'operateur')
  for (const r of ['create', 'edit', 'assign', 'soumettre', 'demarrer', 'suspendre', 'reprendre', 'report_write', 'report_submit']) assert.ok(can('operateur', r), r)
  for (const r of ['delete', 'valider', 'refuser', 'cloturer', 'annuler', 'report_review']) assert.ok(!can('operateur', r), r)
  assert.ok(can('commandement', 'report_review'))
})

test('données de démonstration cohérentes avec les 7 statuts', async () => {
  const rows = await listMissions()
  const by = (s) => rows.filter((m) => m.status === s)
  for (const s of ['planifiee', 'en_attente_validation', 'validee', 'en_cours', 'suspendue', 'terminee', 'annulee']) assert.ok(by(s).length, s)
  for (const m of by('terminee')) assert.equal(m.report.status, 'valide')
  for (const m of by('validee')) assert.ok(m.validation?.by)
  for (const m of by('suspendue')) assert.ok(m.suspension?.reason)
  for (const m of by('annulee')) assert.ok(m.cancellation?.reason)
  for (const m of [...by('planifiee'), ...by('en_attente_validation')]) assert.equal(m.validation, null)
  assert.deepEqual(statusActions(by('terminee')[0]), [])
})

test('parcours complet : soumission, refus motivé, validation, démarrage, suspension, reprise, CR, clôture', async () => {
  const m = await fresh()
  assert.deepEqual(statusActions(m), ['soumettre', 'annuler'])
  await assert.rejects(changeStatus(m.id, 'valider', {}, chef), /impossible/)
  let r = await changeStatus(m.id, 'soumettre', {}, op)
  assert.equal(r.status, 'en_attente_validation')
  await assert.rejects(changeStatus(m.id, 'valider', {}, op), /non autorisée/)
  await assert.rejects(changeStatus(m.id, 'refuser', { reason: 'non' }, chef), /Motif obligatoire/)
  r = await changeStatus(m.id, 'refuser', { reason: 'Effectif insuffisant' }, chef)
  assert.equal(r.status, 'planifiee')
  assert.equal(r.refusal.reason, 'Effectif insuffisant')
  assert.equal(r.history.at(-1).kind, 'refus')
  await changeStatus(m.id, 'soumettre', {}, op)
  r = await changeStatus(m.id, 'valider', {}, chef)
  assert.equal(r.status, 'validee')
  assert.equal(r.validation.by, 'Commandant Test')
  assert.equal(r.refusal, null)
  assert.match(actionBlocker(r, 'demarrer'), /chef de mission/)
  await assert.rejects(changeStatus(m.id, 'demarrer', {}, op), /chef de mission/)
  const free = personnelAvailability(m.id)
  const agent = ROSTER.find((a) => free[a.id].state === 'free')
  await assignPersonnel(m.id, [{ agent_id: agent.id }])
  await setChief(m.id, agent.id)
  r = await changeStatus(m.id, 'demarrer', {}, op)
  assert.equal(r.status, 'en_cours')
  assert.equal(r.report.status, 'brouillon')
  assert.ok(r.started_at)
  const early = await submitReport(m.id, { ...fullReport, actual_end_at: ago(1) }, op).catch((e) => e)
  assert.equal(early.fields.actual_end_at, 'end_before_start') // fin avant le début réel
  r = await changeStatus(m.id, 'suspendre', { reason: 'Tempête de sable' }, op)
  assert.equal(r.status, 'suspendue')
  assert.ok(reportEditable(r))
  r = await changeStatus(m.id, 'reprendre', {}, op)
  assert.equal(r.suspension, null)
  await assert.rejects(changeStatus(m.id, 'cloturer', {}, chef), /compte rendu doit être validé/)
  // Compte rendu
  r = await saveReportDraft(m.id, { result: 'En cours' }, op)
  assert.equal(r.report.status, 'brouillon')
  assert.equal(r.history.at(-1).kind, 'compte_rendu')
  const missing = await submitReport(m.id, { result: 'court' }, op).catch((e) => e)
  assert.ok(missing.fields.actual_end_at && missing.fields.result && missing.fields.objectives && missing.fields.observations)
  const future = await submitReport(m.id, { ...fullReport, actual_end_at: stamp(new Date(Date.now() + 7200000)) }, op).catch((e) => e)
  assert.equal(future.fields.actual_end_at, 'end_future')
  const partial = await submitReport(m.id, { ...fullReport, objectives: 'partiels' }, op).catch((e) => e)
  assert.equal(partial.fields.objectives_detail, 'required')
  const badFile = await submitReport(m.id, { ...fullReport, attachments: [{ name: 'x.exe', type: 'application/x-msdownload', size: 10 }] }, op).catch((e) => e)
  assert.equal(badFile.fields.attachments, 'file_type')
  r = await submitReport(m.id, fullReport, op)
  assert.equal(r.report.status, 'soumis')
  assert.equal(r.report.submitted_by, 'Opérateur Test')
  assert.ok(!reportEditable(r))
  await assert.rejects(saveReportDraft(m.id, fullReport, op), /verrouillé/)
  await assert.rejects(reviewReport(m.id, 'valider', '', op), /non autorisée/)
  await assert.rejects(reviewReport(m.id, 'refuser', '', chef), /Motif de refus/)
  r = await reviewReport(m.id, 'refuser', 'Pièce jointe illisible', chef)
  assert.equal(r.report.status, 'refuse')
  assert.equal(r.report.refusal_reason, 'Pièce jointe illisible')
  assert.ok(reportEditable(r))
  await submitReport(m.id, fullReport, op)
  r = await reviewReport(m.id, 'valider', '', chef)
  assert.equal(r.report.status, 'valide')
  assert.equal(r.report.reviewed_by, 'Commandant Test')
  await assert.rejects(changeStatus(m.id, 'cloturer', {}, op), /non autorisée/)
  r = await changeStatus(m.id, 'cloturer', {}, chef)
  assert.equal(r.status, 'terminee')
  assert.deepEqual(statusActions(r), [])
  const kinds = r.history.map((h) => h.kind)
  for (const k of ['creation', 'statut', 'refus', 'validation', 'affectation', 'compte_rendu']) assert.ok(kinds.includes(k), k)
  assert.ok(r.history.every((h) => h.by && h.at))
})

test('annulation motivée réservée au commandement ; KPI recalculés', async () => {
  const before = missionStats(await listMissions())
  const m = await fresh()
  await assert.rejects(changeStatus(m.id, 'annuler', { reason: 'Ordre annulé' }, op), /non autorisée/)
  await assert.rejects(changeStatus(m.id, 'annuler', { reason: '' }, chef), /Motif/)
  const r = await changeStatus(m.id, 'annuler', { reason: 'Ordre annulé par la wilaya' }, chef)
  assert.equal(r.status, 'annulee')
  assert.equal(r.cancellation.by, 'Commandant Test')
  const after = missionStats(await listMissions())
  assert.equal(after.total, before.total + 1)
  assert.equal(after.preparation, before.preparation)
  assert.equal((await getMission(m.id)).status, 'annulee')
})

test('suppression : refusée à l’opérateur, autorisée au commandement, mission inconnue', async () => {
  const m = await fresh()
  await assert.rejects(deleteMission(m.id, op), /non autorisée/)
  await deleteMission(m.id, chef)
  assert.equal(await getMission(m.id), null)
  await assert.rejects(deleteMission(m.id, chef), /introuvable/)
})
