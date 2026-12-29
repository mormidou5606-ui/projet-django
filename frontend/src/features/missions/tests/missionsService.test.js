// Le serveur est simulé au niveau d'axios : ces tests vérifient les requêtes envoyées et
// les conversions. Les règles de gestion sont testées dans backend/missions/tests/.
import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const memory = () => ({ getItem: () => null, setItem() {}, removeItem() {} })
for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(globalThis, name, { value: memory(), configurable: true })
const { default: api } = await import('#shared/api/client.js')
const { AxiosError } = await import('axios')
const s = await import('../services/missionsService.js')
const { EMPTY_MISSION } = await import('../services/missionValidation.js')
const { can } = await import('../services/missionPermissions.js')

let calls, routes
api.defaults.adapter = async (config) => {
  const url = config.url.replace('/missions/', '')
  const data = typeof config.data === 'string' ? JSON.parse(config.data) : config.data
  calls.push({ method: config.method, url, params: config.params, data })
  const answer = routes[`${config.method} ${url}`]
  if (!answer) throw new Error(`Requête inattendue : ${config.method} ${url}`)
  const [status, body] = typeof answer === 'function' ? answer(data) : answer
  const response = { status, data: body, headers: {}, config }
  if (status >= 400) throw new AxiosError('refus', undefined, config, null, response)
  return response
}
beforeEach(() => {
  calls = []
  routes = {}
})

const iso = (stamp) => new Date(stamp).toISOString()
const row = (over = {}) => ({
  id: 1,
  reference: 'FA-2027-001',
  title: 'Sécurisation fictive',
  type: 'escorte',
  status: 'planifiee',
  unit_id: 5,
  unit: 'Unité fictive',
  place: 'Lieu fictif',
  province: '09.541',
  commune: 'Commune fictive',
  latitude: null,
  longitude: null,
  staff: 10,
  start_at: iso('2027-01-10T08:00'),
  end_at: iso('2027-01-12T18:00'),
  report_status: null,
  version: 3,
  ...over,
})
const detail = (over = {}) => ({
  ...row(),
  objective: 'Objectif fictif',
  priority: 'normale',
  authority: 'Autorité fictive',
  order_ref: 'OM-1',
  fondement_emploi: 'cmd_provincial',
  confidentialite: 'normal',
  chief: 'Chef fictif',
  vehicles: { ambulance: 1 },
  equipment: [],
  equipment_other: '',
  notes: '',
  access: { internal: true, sensitive: false },
  rights: ['modifier', 'affecter'],
  actions: [{ action: 'soumettre', label: 'Soumettre', blocker: null }],
  validation: null,
  refusal: null,
  suspension: null,
  cancellation: null,
  personnel: [],
  assigned_vehicles: [],
  materials: [],
  order_file: null,
  attachments: [],
  report: null,
  history: [{ at: iso('2027-01-01T09:30'), kind: 'creation', by: 'X', detail: 'Mission créée.' }],
  ...over,
})
const pdf = (name) => new File(['%PDF-1.4'], name, { type: 'application/pdf' })
const doc = (id) => ({ id, name: `${id}.pdf`, type: 'application/pdf', size: 10, url: `/api/missions/1/documents/${id}/` })

test('liste : toutes les pages, dates locales et champs dérivés', async () => {
  let page = 0
  routes['get '] = () => (++page === 1 ? [200, { results: [row()], next: 'x' }] : [200, { results: [row({ id: 2, report_status: 'soumis', status: 'en_cours' })], next: null }])
  const rows = await s.listMissions({ group: 'ouverte' })
  assert.deepEqual(calls.map((c) => [c.params.group, c.params.page]), [['ouverte', 1], ['ouverte', 2]])
  assert.deepEqual(rows.map((m) => m.id), [1, 2])
  assert.equal(rows[0].start_at, '2027-01-10T08:00')
  assert.equal(rows[0].end_date, '2027-01-12')
  assert.equal(rows[0].unit_id, '5')
  assert.equal(s.missionPosition(rows[0]), null)
  assert.deepEqual(s.missionStats(rows), { total: 2, preparation: 1, a_valider: 1, en_cours: 1, terminee: 0 })
})

test('filtres : recherche sans accents, type, statut, unité, période ; mêmes paramètres à l’export', () => {
  const none = { term: '', type: '', status: '', unit: '', from: '', to: '' }
  const rows = [row(), row({ id: 2, title: 'Autre', type: 'patrouille_rurale', unit_id: 6, status: 'validee', start_at: iso('2027-02-01T08:00'), end_at: iso('2027-02-02T08:00') })].map(s.missionFromApi)
  const ids = (f) => s.filterMissions(rows, { ...none, ...f }).map((m) => m.id)
  assert.deepEqual(ids({}), [1, 2])
  assert.deepEqual(ids({ term: 'securisation' }), [1])
  assert.deepEqual(ids({ term: 'fa-2027' }), [1, 2])
  assert.deepEqual(ids({ type: 'patrouille_rurale', status: 'validee' }), [2])
  assert.deepEqual(ids({ unit: '5' }), [1])
  assert.deepEqual(ids({ from: '2027-01-12', to: '2027-01-31' }), [1])
  assert.deepEqual(s.exportParams({ ...none, term: ' a ', unit: '5' }, 'en_cours', 'csv'), { search: 'a', unit: '5', group: 'en_cours', sortie: 'csv' })
})

test('fiche : volet interne absent, mission introuvable, panne', async () => {
  const { personnel, history, order_file, report, materials, assigned_vehicles, attachments, ...outside } = detail({ access: { internal: false, sensitive: false }, rights: [] })
  assert.ok(personnel && history && materials && assigned_vehicles && attachments && order_file === null && report === null)
  routes['get 1/'] = [200, outside]
  const m = await s.getMission(1)
  assert.deepEqual([m.personnel, m.materials, m.history, m.attachments, m.report], [[], [], [], [], null])
  assert.ok(!can(m.rights, 'edit') && !can(undefined, 'edit') && can(['modifier'], 'edit'))
  routes['get 9/'] = [404, { detail: 'Introuvable' }]
  assert.equal(await s.getMission(9), null)
  routes['get 8/'] = [500, '']
  await assert.rejects(s.getMission(8), /Erreur du serveur/)
})

test('création : conversion des champs, puis envoi des pièces', async () => {
  routes['post '] = [201, detail()]
  routes['post 1/documents/'] = [201, {}]
  const form = { ...s.missionFromApi(detail()), staff: '12', vehicles: { ambulance: '2', citerne: '', minibus: '0' }, delegate: '', order_file: pdf('om.pdf'), attachments: [pdf('a.pdf')] }
  const { mission, warning } = await s.createMission(form)
  assert.equal(mission.reference, 'FA-2027-001')
  assert.equal(warning, '')
  const sent = calls[0].data
  assert.equal(sent.start_at, iso('2027-01-10T08:00'))
  assert.deepEqual([sent.staff, sent.unit_id, sent.delegate, sent.latitude], [12, 5, null, null])
  assert.deepEqual(sent.vehicles, { ambulance: 2 })
  assert.ok(!('status' in sent) && !('order_file' in sent) && !('region' in sent))
  assert.deepEqual(calls.slice(1).map((c) => [c.data.get('nature'), c.data.get('fichier').name]), [
    ['ordre_mission', 'om.pdf'],
    ['piece_mission', 'a.pdf'],
  ])
})

test('formulaire simplifié : les données qu’il ne montre pas ne sont ni envoyées ni effacées', async () => {
  const original = s.missionFromApi(detail({ region: 'MA-09' }))
  const form = Object.fromEntries(Object.keys(EMPTY_MISSION).map((k) => [k, original[k] ?? EMPTY_MISSION[k]]))
  assert.deepEqual(s.changedFields(original, form), [])
  assert.deepEqual(s.changedFields(original, { ...form, title: 'Titre corrigé' }), ['title'])
  routes['post '] = [201, detail()]
  await s.createMission(form)
  for (const hidden of ['priority', 'place', 'chief', 'staff', 'fondement_emploi', 'confidentialite', 'vehicles', 'equipment']) assert.ok(!(hidden in calls[0].data), hidden)
})

test('création : un envoi de fichier refusé ne masque pas la mission créée', async () => {
  routes['post '] = [201, detail()]
  routes['post 1/documents/'] = [400, { errors: { fichier: ['Formats acceptés : PDF, JPG et PNG.'] } }]
  const { mission, warning } = await s.createMission({ ...s.missionFromApi(detail()), order_file: pdf('faux.pdf') })
  assert.equal(mission.id, 1)
  assert.match(warning, /Formats acceptés/)
  routes['post '] = [400, { errors: { unit_id: ['Structure désactivée.'] } }]
  const error = await s.createMission(s.missionFromApi(detail())).catch((e) => e)
  assert.equal(error.fields.unit_id, 'Structure désactivée.')
})

test('modification : seuls les champs changés et la version sont envoyés', async () => {
  const before = s.missionFromApi(detail({ order_file: doc(4), attachments: [doc(5), doc(6)] }))
  assert.deepEqual(s.changedFields(before, { ...before, staff: '10', vehicles: { ambulance: '1', citerne: '' } }), [])
  assert.deepEqual(s.changedFields(before, { ...before, commune: 'Autre' }).sort(), ['province', 'commune'].sort())
  routes['patch 1/'] = [200, detail({ version: 4 })]
  routes['delete 1/documents/4/'] = [204, '']
  routes['delete 1/documents/6/'] = [404, {}]
  routes['post 1/documents/'] = [201, {}]
  routes['get 1/'] = [200, detail({ version: 4 })]
  await s.updateMission(before, { ...before, place: 'Nouveau lieu', order_file: pdf('om2.pdf'), attachments: [before.attachments[0]] })
  assert.deepEqual(calls[0].data, { place: 'Nouveau lieu', version: 3 })
  assert.deepEqual(calls.map((c) => `${c.method} ${c.url}`), ['patch 1/', 'delete 1/documents/4/', 'post 1/documents/', 'delete 1/documents/6/', 'get 1/'])
})

test('modification : conflit de version signalé, sans toucher aux pièces ; sortie du périmètre', async () => {
  const before = s.missionFromApi(detail())
  routes['patch 1/'] = [409, { detail: 'Mission modifiée entre-temps.' }]
  await assert.rejects(s.updateMission(before, { ...before, place: 'X', attachments: [pdf('b.pdf')] }), /entre-temps/)
  assert.equal(calls.length, 1)
  routes['patch 1/'] = [204, '']
  assert.equal(await s.updateMission(before, { ...before, unit_id: '8' }), null)
})

test('statuts et affectations : routes, corps et refus du serveur', async () => {
  const m = s.missionFromApi(detail())
  const ok = [200, detail()]
  Object.assign(routes, {
    'post 1/transitions/': ok,
    'post 1/personnel/': ok,
    'patch 1/personnel/7/': ok,
    'delete 1/personnel/7/': ok,
    'post 1/vehicules/': ok,
    'delete 1/vehicules/3/': ok,
    'put 1/materiel/2/': ok,
    'delete 1/materiel/2/': ok,
    'post 1/compte-rendu/revue/': ok,
    'delete 1/': [204, ''],
  })
  await s.changeStatus(m, 'refuser', 'Motif fictif')
  await s.assignPersonnel(m, [{ agent_id: 7, role: 'Agent' }])
  await s.setChief(m, 7)
  await s.removePersonnel(m, 7)
  await s.assignVehicles(m, [3])
  await s.removeVehicle(m, 3)
  await s.saveMaterial(m, { item_id: '2', planned: '4', assigned: '1', condition: 'bon' })
  await s.removeMaterial(m, 2)
  await s.reviewReport(m, 'valider', '')
  await s.deleteMission(1)
  assert.deepEqual(calls.map((c) => c.data).filter(Boolean), [
    { action: 'refuser', reason: 'Motif fictif', version: 3 },
    { entries: [{ agent_id: 7, role: 'Agent' }], version: 3 },
    { role: 'Chef de mission' },
    { vehicle_ids: [3], version: 3 },
    { planned: 4, assigned: 1, condition: 'bon' },
    { decision: 'valider', reason: '' },
  ])
  assert.equal(calls.length, 10)
  routes['post 1/transitions/'] = [403, { detail: 'Action non autorisée pour votre rôle ou votre périmètre.' }]
  await assert.rejects(s.changeStatus(m, 'valider'), /non autorisée/)
})

test('compte rendu : contrôle local, envoi unique des pièces, soumission', async () => {
  const report = { status: 'brouillon', actual_end_at: null, result: '', objectives: null, objectives_detail: '', incidents: [], observations: '', recommendations: '', attachments: [], version: 2 }
  const m = s.missionFromApi(detail({ status: 'en_cours', started_at: iso('2026-01-10T08:00'), report }))
  assert.ok(s.reportEditable(m))
  assert.equal(m.report.actual_end_at, '')
  const empty = await s.saveReport(m, m.report, true).catch((e) => e)
  assert.equal(empty.fields.result, 'required')
  assert.equal(calls.length, 0)

  const form = {
    ...m.report,
    actual_end_at: '2026-01-11T08:00',
    result: 'Résultat fictif complet.',
    objectives: 'atteints',
    observations: 'Observations fictives.',
    incidents: [{ at: '2026-01-10T10:00', level: 'faible', text: 'Fictif' }],
    attachments: [pdf('cr.pdf')],
  }
  routes['post 1/documents/'] = [201, {}]
  routes['put 1/compte-rendu/'] = [409, { detail: 'Conflit.' }]
  await assert.rejects(s.saveReport(m, form, true), /Conflit/)
  routes['put 1/compte-rendu/'] = [200, detail()]
  await s.saveReport(m, form, true)
  assert.deepEqual(calls.map((c) => c.method), ['post', 'put', 'put']) // pièce envoyée une seule fois
  assert.deepEqual(calls[2].params, { submit: 1 })
  assert.equal(calls[2].data.version, 2)
  assert.equal(calls[2].data.incidents[0].at, iso('2026-01-10T10:00'))
})

test('référentiels et véhicules', async () => {
  routes['get referentiels/'] = [
    200,
    {
      types: [{ code: 'protection_site', libelle: 'Protection', libelle_court: 'Site' }],
      vehicle_types: [{ code: 'ambulance', libelle: 'Ambulance', modele: null, total: 2, disponibles: 1 }],
      grades: [{ code: 'ip_1', libelle: 'Inspecteur principal de 1re classe', corps: 'Inspecteurs principaux', modele: 'colonel' }],
      modeles_generiques: [],
      functions: ['Agent'],
      catalog: [{ id: 1, designation: 'Radio', categorie: 'Transmissions', stock_total: 0 }],
      units: [{ id: 5, name: 'Unité', type: 'autre' }],
      fondements: [],
      delegates: [],
      rights: ['creer'],
    },
  ]
  const refs = await s.loadReferentials()
  assert.deepEqual([refs.vehicleTypes[0].disponibles, refs.grades[0].modele], [1, 'colonel'])
  assert.equal(refs.units[0].id, '5')
  assert.ok(can(refs.rights, 'create'))
  assert.equal(s.vehicleStatus({ etat: 'disponible' }, { status: 'en_cours' }), 'en_mission')
  assert.equal(s.vehicleStatus({ etat: 'maintenance' }, { status: 'en_cours' }), 'maintenance')
  assert.ok(s.isEditable(row()) && !s.isEditable({ status: 'annulee' }) && s.isDeletable(row()) && !s.isDeletable({ status: 'validee' }))
})

test('éléments 3D : envoyés seulement s’ils changent', () => {
  const element = { modele: 'agent', latitude: 30.4, longitude: -9.5, orientation: 0 }
  const before = s.missionFromApi(detail({ elements: [element] }))
  assert.deepEqual(s.missionFromApi(detail()).elements, [])
  assert.deepEqual(s.changedFields(before, { ...before, elements: [{ ...element }] }), [])
  assert.deepEqual(s.changedFields(before, { ...before, elements: [{ ...element, orientation: 45 }] }), ['elements'])
})

test('repère de la mission : au centre de sa zone, sinon à sa position', () => {
  const position = { latitude: 30, longitude: -9 }
  const proche = (p, lng, lat) => assert.ok(Math.abs(p.lng - lng) < 1e-9 && Math.abs(p.lat - lat) < 1e-9, JSON.stringify(p))
  proche(s.missionMarker({ ...position, zone: [] }), -9, 30)
  proche(s.missionMarker({ ...position, zone: [[-9, 30], [-8, 30], [-8, 32], [-9, 32]] }), -8.5, 31)
  assert.equal(s.missionMarker({ latitude: '', longitude: '', zone: [] }), null)
  // Zone en U : le centre de gravité tombe dans le creux, le repère reste dans une branche.
  const u = s.missionMarker({ ...position, zone: [[0, 0], [10, 0], [10, 10], [8, 10], [8, 1], [2, 1], [2, 10], [0, 10]] })
  assert.ok(u.lng < 2 || u.lng > 8, JSON.stringify(u))
})
