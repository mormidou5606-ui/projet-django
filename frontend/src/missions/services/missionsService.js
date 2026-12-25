// Couche service du module « Gestion des missions ».
// Seul point d'accès aux données pour les pages et composants. Aujourd'hui les
// données sont fictives et en mémoire (mock/missionsMock.js) ; toutes les
// fonctions renvoient déjà des Promises (rejet = Error avec message affichable,
// et err.fields pour les erreurs de validation), afin de remplacer chaque corps
// par un appel src/api.js sans toucher aux pages.
//
// Contrat REST envisagé pour le backend (à confirmer) :
//   listMissions()                     GET    /missions/
//   getMission(id)                     GET    /missions/:id/
//   createMission(data, by)            POST   /missions/
//   updateMission(id, data, by)        PATCH  /missions/:id/
//   deleteMission(id, actor)           DELETE /missions/:id/
//   assignPersonnel / updatePersonnel / setChief / removePersonnel
//                                      POST|PATCH|DELETE /missions/:id/personnel/
//   assignVehicles / removeVehicle     POST|DELETE /missions/:id/vehicules/
//   saveMaterial / removeMaterial      PUT|DELETE  /missions/:id/materiel/:item/
//   changeStatus(id, action, {reason}) POST   /missions/:id/transitions/ {action, reason}
//   saveReportDraft / submitReport     PUT    /missions/:id/compte-rendu/ (?submit=1)
//   reviewReport(id, decision, reason) POST   /missions/:id/compte-rendu/revue/
//   personnelAvailability / vehicleAvailability / materialAvailable
//                                      GET    /missions/:id/disponibilites/
// L'historique, les KPI (missionStats) et le filtrage pourront être calculés
// côté serveur ; les droits (missionPermissions.js) devront y être revérifiés.

import { validateReport } from './missionValidation.js'
import { can } from './missionPermissions.js'
import { localStamp } from './time.js'
import {
  FUNCTIONS,
  STATUS_ACTIONS,
  MATERIAL_CONDITIONS,
  EMPTY_REPORT,
  MIN_REASON,
  statusLabel,
} from './referentials.js'
import { ROWS, seedMission, ROSTER, FLEET, CATALOG, LOCATION_COORDS, UNIT_SITES, POINTS_OF_INTEREST } from './mock/missionsMock.js'

// Les pages importent référentiels et données de référence depuis ce service.
export * from './referentials.js'
export { ROSTER, FLEET, CATALOG, UNIT_SITES, POINTS_OF_INTEREST }

// Position cartographique d'une mission ({ lat, lng }) ou null si le lieu est inconnu.
// API : champ géographique de la mission (GET /missions/?statut=en_cours&champs=geo).
export function missionPosition(m) {
  const c = m.coords || LOCATION_COORDS[m.location]
  return c ? { lat: c[0], lng: c[1] } : null
}

// Latence réseau simulée (navigateur uniquement, 0 dans les tests Node) : rend visibles
// les états de chargement et d'attente, comme avec l'API réelle.
const LATENCY = typeof window === 'undefined' ? 0 : 280
const respond = (value) => (LATENCY ? new Promise((ok) => setTimeout(() => ok(value), LATENCY)) : Promise.resolve(value))
const refuse = (error) => (LATENCY ? new Promise((_, ko) => setTimeout(() => ko(error), LATENCY)) : Promise.reject(error))

let store = ROWS.map(seedMission)

const DERIVED = (m) => ({
  location: m.place,
  staff: Number(m.staff),
  start_date: m.start_at.slice(0, 10),
  end_date: m.end_at.slice(0, 10),
})

export function getMission(id) {
  const m = store.find((x) => x.id === Number(id))
  return respond(m ? structuredClone(m) : null)
}

// Champs suivis dans l'historique lors d'une modification.
export const TRACKED_FIELDS = {
  title: 'intitulé', type: 'type', objective: 'objectif', priority: 'priorité', authority: 'autorité demandeuse',
  order_ref: "référence de l'ordre", region: 'région', province: 'province', commune: 'commune', place: 'lieu',
  start_at: 'début', end_at: 'fin', unit: 'unité', chief: 'chef de mission', staff: 'effectif prévu',
  vehicles: 'véhicules', equipment: 'équipements', equipment_other: 'autres équipements',
  order_file: 'ordre de mission', attachments: 'pièces jointes', notes: 'observations',
}

const EDITABLE_FIELDS = [...Object.keys(TRACKED_FIELDS), 'region_name', 'province_name']

export function changedFields(before, after) {
  return Object.keys(TRACKED_FIELDS).filter((k) => JSON.stringify(before[k] ?? '') !== JSON.stringify(after[k] ?? ''))
}

export function updateMission(id, data, by = 'Utilisateur') {
  const i = store.findIndex((x) => x.id === Number(id))
  if (i < 0) return refuse(new Error('Mission introuvable'))
  const before = store[i]
  const fields = changedFields(before, data)
  // Seuls les champs du formulaire sont modifiables ici : statut, affectations,
  // compte rendu et historique passent par leurs fonctions dédiées.
  const fieldsData = Object.fromEntries(EDITABLE_FIELDS.filter((k) => k in data).map((k) => [k, data[k]]))
  const assignments = { chief_id: before.chief_id, personnel: before.personnel, vehicle_ids: before.vehicle_ids, materials: before.materials }
  // Chef saisi à la main différent de l'agent désigné : la désignation tombe.
  if (before.chief_id && fieldsData.chief !== undefined && fieldsData.chief !== before.chief) {
    assignments.chief_id = null
    assignments.personnel = before.personnel.map((p) => (p.role === 'Chef de mission' ? { ...p, role: 'Adjoint au chef de mission' } : p))
  }
  const merged = { ...before, ...fieldsData }
  const mission = { ...merged, ...DERIVED(merged), ...assignments, id: before.id, reference: before.reference, status: before.status }
  if (fields.length)
    mission.history = [
      ...before.history,
      {
        at: localStamp(),
        kind: 'modification',
        by,
        detail: 'Champs modifiés : ' + fields.map((k) => TRACKED_FIELDS[k]).join(', ') + '.',
      },
    ]
  store = store.map((x, j) => (j === i ? mission : x))
  return respond(structuredClone(mission))
}

export function listMissions() {
  return respond(store.map((m) => structuredClone(m)))
}

// Ajoute une mission au jeu de données fictif, en tête de liste, statut « Planifiée ».
export function createMission(data, by) {
  const year = data.start_at.slice(0, 4)
  const next =
    Math.max(0, ...store.map((m) => Number(m.reference.split('-')[2]) || 0)) + 1
  const mission = {
    ...data,
    ...DERIVED(data),
    id: Math.max(0, ...store.map((m) => m.id)) + 1,
    reference: `FA-${year}-${String(next).padStart(3, '0')}`,
    status: 'planifiee',
    chief_id: null,
    personnel: [],
    vehicle_ids: [],
    materials: [],
    report: null,
    started_at: '',
    validation: null,
    refusal: null,
    suspension: null,
    cancellation: null,
    history: [
      { at: localStamp(), kind: 'creation', by: by || 'Utilisateur', detail: 'Mission créée.' },
    ],
  }
  store = [mission, ...store]
  return respond(structuredClone(mission))
}

export function deleteMission(id, actor) {
  if (actor && !can(actor.role, 'delete')) return fail('Action non autorisée pour votre rôle.')
  if (!store.some((m) => m.id === Number(id))) return fail('Mission introuvable')
  store = store.filter((m) => m.id !== Number(id))
  return respond()
}

// Filtrage côté client : recherche (référence ou intitulé), type, statut,
// unité et période (missions qui chevauchent l'intervalle choisi).
export function filterMissions(rows, { term, type, status, unit, from, to }) {
  const q = normalize(term)
  return rows.filter(
    (m) =>
      (!q || normalize(m.reference).includes(q) || normalize(m.title).includes(q)) &&
      (!type || m.type === type) &&
      (!status || m.status === status) &&
      (!unit || m.unit === unit) &&
      (!from || m.end_date >= from) &&
      (!to || m.start_date <= to),
  )
}

// Groupes du cycle de vie : partagés par les KPI et les onglets de la liste,
// pour que le compteur d'un onglet corresponde toujours à son contenu.
const GROUP_RULES = {
  preparation: (m) => ['planifiee', 'en_attente_validation', 'validee'].includes(m.status),
  a_valider: (m) => m.status === 'en_attente_validation' || m.report?.status === 'soumis',
  en_cours: (m) => ['en_cours', 'suspendue'].includes(m.status),
  terminee: (m) => m.status === 'terminee',
}
export const MISSION_GROUPS = Object.keys(GROUP_RULES)
export const inGroup = (m, group) => !group || !GROUP_RULES[group] || GROUP_RULES[group](m)

export function missionStats(rows) {
  const count = (group) => rows.filter(GROUP_RULES[group]).length
  return {
    total: rows.length,
    preparation: count('preparation'),
    a_valider: count('a_valider'),
    en_cours: count('en_cours'),
    terminee: count('terminee'),
  }
}

function normalize(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

// ===========================================================================
// Étape 5 — Affectations : personnel, véhicules et matériel (données fictives).
// Un agent ou un véhicule ne peut pas servir sur deux missions actives qui se
// chevauchent ; le matériel est limité par le stock disponible sur la période.

const ACTIVE = (m) => m.status !== 'annulee'
const overlaps = (a, b) => a.start_at < b.end_at && b.start_at < a.end_at
const others = (m) => store.filter((x) => x.id !== m.id && ACTIVE(x) && overlaps(x, m))
export const agentName = (a) => `${a.grade} ${a.first_name} ${a.last_name}`
const find = (id) => {
  const m = store.find((x) => x.id === Number(id))
  if (!m) throw new Error('Mission introuvable')
  return m
}
const CLOSED = (m) => ['terminee', 'annulee'].includes(m.status)
// Une mission terminée ou annulée n'est plus modifiable.
export const isEditable = (m) => !CLOSED(m)

// Disponibilité de chaque agent pour la mission : libre, déjà affecté ou occupé ailleurs.
export function personnelAvailability(missionId) {
  const m = find(missionId)
  const busy = new Map()
  for (const o of others(m)) for (const p of o.personnel) busy.set(p.agent_id, o.reference)
  const mine = new Set(m.personnel.map((p) => p.agent_id))
  return Object.fromEntries(
    ROSTER.map((a) => [a.id, mine.has(a.id) ? { state: 'assigned' } : busy.has(a.id) ? { state: 'busy', ref: busy.get(a.id) } : { state: 'free' }]),
  )
}

export function vehicleAvailability(missionId) {
  const m = find(missionId)
  const busy = new Map()
  for (const o of others(m)) for (const v of o.vehicle_ids) busy.set(v, o.reference)
  const mine = new Set(m.vehicle_ids)
  return Object.fromEntries(
    FLEET.map((v) => [
      v.id,
      mine.has(v.id)
        ? { state: 'assigned' }
        : v.maintenance
          ? { state: 'maintenance' }
          : busy.has(v.id)
            ? { state: 'busy', ref: busy.get(v.id) }
            : { state: 'free' },
    ]),
  )
}

// Statut courant d'un véhicule du parc (indépendant d'une mission).
export function vehicleStatus(v) {
  if (v.maintenance) return 'maintenance'
  const now = localStamp()
  return store.some((m) => m.status === 'en_cours' && m.vehicle_ids.includes(v.id) && m.start_at <= now && now <= m.end_at)
    ? 'en_mission'
    : 'disponible'
}

// Quantité encore disponible d'un article sur la période de la mission.
export function materialAvailable(missionId, itemId) {
  const m = find(missionId)
  const item = CATALOG.find((c) => c.id === Number(itemId))
  const used = others(m).reduce((n, o) => n + (o.materials.find((x) => x.item_id === item.id)?.assigned || 0), 0)
  return Math.max(0, item.stock - used)
}

function commit(m, detail, by, kind = 'affectation') {
  m.history = [...m.history, { at: localStamp(), kind, by: by || 'Utilisateur', detail }]
  store = store.map((x) => (x.id === m.id ? m : x))
  return respond(structuredClone(m))
}
const guard = (m) => {
  if (CLOSED(m)) throw new Error('Mission clôturée : affectations verrouillées.')
}
const fail = (message) => refuse(new Error(message))

export function assignPersonnel(missionId, entries, by) {
  try {
    const m = structuredClone(find(missionId))
    guard(m)
    const free = personnelAvailability(missionId)
    const ids = entries.map((e) => Number(e.agent_id))
    if (new Set(ids).size !== ids.length) return fail('Agent sélectionné plusieurs fois.')
    for (const id of ids) {
      if (free[id]?.state === 'assigned') return fail('Agent déjà affecté à cette mission.')
      if (free[id]?.state === 'busy') return fail(`Agent indisponible : déjà engagé sur ${free[id].ref}.`)
      if (!free[id]) return fail('Agent inconnu.')
    }
    if (m.personnel.length + ids.length > Number(m.staff)) return fail(`Effectif prévu dépassé (${m.staff}).`)
    m.personnel = [...m.personnel, ...entries.map((e) => ({ agent_id: Number(e.agent_id), role: e.role || 'Agent' }))]
    const names = ids.map((id) => agentName(ROSTER[id - 1])).join(', ')
    return commit(m, `Personnel affecté : ${names}.`, by)
  } catch (e) {
    return fail(e.message)
  }
}

export function updatePersonnel(missionId, agentId, role, by) {
  try {
    const m = structuredClone(find(missionId))
    guard(m)
    const row = m.personnel.find((p) => p.agent_id === Number(agentId))
    if (!row) return fail('Affectation introuvable.')
    if (row.role === role) return respond(m)
    if (m.chief_id === row.agent_id && role !== 'Chef de mission') m.chief_id = null
    row.role = role
    return commit(m, `Fonction modifiée : ${agentName(ROSTER[row.agent_id - 1])} → ${role}.`, by)
  } catch (e) {
    return fail(e.message)
  }
}

export function setChief(missionId, agentId, by) {
  try {
    const m = structuredClone(find(missionId))
    guard(m)
    const row = m.personnel.find((p) => p.agent_id === Number(agentId))
    if (!row) return fail('Le chef doit être affecté à la mission.')
    for (const p of m.personnel) if (p.role === 'Chef de mission' && p !== row) p.role = 'Adjoint au chef de mission'
    row.role = 'Chef de mission'
    m.chief_id = row.agent_id
    m.chief = agentName(ROSTER[row.agent_id - 1])
    return commit(m, `Chef de mission désigné : ${m.chief}.`, by)
  } catch (e) {
    return fail(e.message)
  }
}

export function removePersonnel(missionId, agentId, by) {
  try {
    const m = structuredClone(find(missionId))
    guard(m)
    const id = Number(agentId)
    if (!m.personnel.some((p) => p.agent_id === id)) return fail('Affectation introuvable.')
    m.personnel = m.personnel.filter((p) => p.agent_id !== id)
    if (m.chief_id === id) m.chief_id = null
    return commit(m, `Personnel retiré : ${agentName(ROSTER[id - 1])}.`, by, 'retrait')
  } catch (e) {
    return fail(e.message)
  }
}

export function assignVehicles(missionId, vehicleIds, by) {
  try {
    const m = structuredClone(find(missionId))
    guard(m)
    const free = vehicleAvailability(missionId)
    const ids = vehicleIds.map(Number)
    if (new Set(ids).size !== ids.length) return fail('Véhicule sélectionné plusieurs fois.')
    for (const id of ids) {
      const s = free[id]?.state
      if (s === 'assigned') return fail('Véhicule déjà affecté à cette mission.')
      if (s === 'maintenance') return fail('Véhicule en maintenance.')
      if (s === 'busy') return fail(`Véhicule indisponible : engagé sur ${free[id].ref}.`)
      if (!s) return fail('Véhicule inconnu.')
    }
    m.vehicle_ids = [...m.vehicle_ids, ...ids]
    return commit(m, `Véhicule(s) affecté(s) : ${ids.map((id) => FLEET[id - 1].plate).join(', ')}.`, by)
  } catch (e) {
    return fail(e.message)
  }
}

export function removeVehicle(missionId, vehicleId, by) {
  try {
    const m = structuredClone(find(missionId))
    guard(m)
    const id = Number(vehicleId)
    if (!m.vehicle_ids.includes(id)) return fail('Affectation introuvable.')
    m.vehicle_ids = m.vehicle_ids.filter((v) => v !== id)
    return commit(m, `Véhicule retiré : ${FLEET[id - 1].plate}.`, by, 'retrait')
  } catch (e) {
    return fail(e.message)
  }
}

// Ajoute ou met à jour une ligne de matériel (quantités entières, affectée ≤ prévue ≤ 9999, affectée ≤ stock disponible).
export function saveMaterial(missionId, { item_id, planned, assigned, condition }, by) {
  try {
    const m = structuredClone(find(missionId))
    guard(m)
    const item = CATALOG.find((c) => c.id === Number(item_id))
    if (!item) return fail('Article inconnu.')
    const p = Number(planned),
      a = Number(assigned)
    if (!Number.isInteger(p) || p < 1 || p > 9999) return fail('Quantité prévue : nombre entier de 1 à 9999.')
    if (!Number.isInteger(a) || a < 0) return fail('Quantité affectée : nombre entier positif.')
    if (a > p) return fail('La quantité affectée dépasse la quantité prévue.')
    const available = materialAvailable(missionId, item.id)
    if (a > available) return fail(`Stock insuffisant : ${available} disponible(s) sur la période.`)
    if (!MATERIAL_CONDITIONS.some((c) => c.value === condition)) return fail('État invalide.')
    const line = { item_id: item.id, planned: p, assigned: a, condition }
    const exists = m.materials.some((x) => x.item_id === item.id)
    m.materials = exists ? m.materials.map((x) => (x.item_id === item.id ? line : x)) : [...m.materials, line]
    return commit(m, `${exists ? 'Matériel modifié' : 'Matériel affecté'} : ${item.name} (${a}/${p}).`, by)
  } catch (e) {
    return fail(e.message)
  }
}

export function removeMaterial(missionId, itemId, by) {
  try {
    const m = structuredClone(find(missionId))
    guard(m)
    const id = Number(itemId)
    if (!m.materials.some((x) => x.item_id === id)) return fail('Affectation introuvable.')
    m.materials = m.materials.filter((x) => x.item_id !== id)
    return commit(m, `Matériel retiré : ${CATALOG[id - 1].name}.`, by, 'retrait')
  } catch (e) {
    return fail(e.message)
  }
}

// ---------------------------------------------------------------------------
// Étape 6 : cycle de vie (statuts), compte rendu et validation hiérarchique.
// Chaque action vérifie la transition, le droit du rôle et écrit l'historique.

// Actions proposées pour le statut courant (sans tenir compte du rôle).
export const statusActions = (m) => Object.keys(STATUS_ACTIONS).filter((k) => STATUS_ACTIONS[k].from.includes(m.status))

// Condition métier bloquante, ou null.
export function actionBlocker(m, action) {
  if (action === 'demarrer' && !m.chief_id) return 'Désignez un chef de mission dans l’onglet Personnel avant de démarrer.'
  if (action === 'cloturer' && m.report?.status !== 'valide') return 'Le compte rendu doit être validé avant la clôture.'
  return null
}

const actorName = (actor) => actor?.name || 'Utilisateur'
function allow(actor, right) {
  if (!can(actor?.role, right)) throw new Error('Action non autorisée pour votre rôle.')
}
function save(m, entry) {
  m.history = [...m.history, { at: localStamp(), ...entry }]
  store = store.map((x) => (x.id === m.id ? m : x))
  return respond(structuredClone(m))
}

export function changeStatus(missionId, action, { reason = '' } = {}, actor) {
  try {
    const def = STATUS_ACTIONS[action]
    if (!def) return fail('Action inconnue.')
    allow(actor, action)
    const m = structuredClone(find(missionId))
    if (!def.from.includes(m.status)) return fail(`Action impossible depuis le statut « ${statusLabel(m.status)} ».`)
    const blocker = actionBlocker(m, action)
    if (blocker) return fail(blocker)
    const why = String(reason).trim()
    if (def.reason && why.length < MIN_REASON) return fail(`Motif obligatoire (${MIN_REASON} caractères minimum).`)
    const at = localStamp()
    const by = actorName(actor)
    const from = m.status
    m.status = def.to
    if (action === 'valider') Object.assign(m, { validation: { by, at }, refusal: null })
    if (action === 'refuser') m.refusal = { by, at, reason: why }
    if (action === 'suspendre') m.suspension = { by, at, reason: why }
    if (action === 'reprendre') m.suspension = null
    if (action === 'annuler') m.cancellation = { by, at, reason: why }
    if (action === 'demarrer') {
      m.started_at = at // début réel (peut précéder ou suivre le début prévu)
      if (!m.report) m.report = structuredClone(EMPTY_REPORT)
    }
    const detail = `${statusLabel(from)} → ${statusLabel(def.to)}${why ? ` — Motif : ${why}` : ''}`
    return save(m, { kind: def.kind, by, detail })
  } catch (e) {
    return fail(e.message)
  }
}

export const reportEditable = (m) =>
  ['en_cours', 'suspendue'].includes(m.status) && ['brouillon', 'refuse'].includes(m.report?.status)

const REPORT_FIELDS = ['actual_end_at', 'result', 'objectives', 'objectives_detail', 'incidents', 'observations', 'recommendations', 'attachments']
const pickReport = (d) =>
  Object.fromEntries(
    REPORT_FIELDS.map((k) => [
      k,
      k === 'incidents'
        ? (d.incidents || []).map(({ at, level, text }) => ({ at, level, text: String(text).trim() }))
        : k === 'attachments'
          ? (d.attachments || []).map(({ name, type, size, url }) => ({ name, type, size, ...(url ? { url } : {}) }))
          : typeof d[k] === 'string'
            ? d[k].trim()
            : d[k] ?? '',
    ]),
  )

function writeReport(missionId, data, actor, submit) {
  try {
    allow(actor, submit ? 'report_submit' : 'report_write')
    const m = structuredClone(find(missionId))
    if (!m.report) return fail('Le compte rendu sera disponible une fois la mission démarrée.')
    if (!reportEditable(m)) return fail('Compte rendu verrouillé : déjà soumis, validé ou mission clôturée.')
    const fields = pickReport(data)
    const errors = validateReport(fields, m, localStamp(), submit)
    if (Object.keys(errors).length) {
      const err = new Error(submit ? 'Compte rendu incomplet : corrigez les champs signalés.' : 'Brouillon invalide : corrigez les champs signalés.')
      err.fields = errors
      return refuse(err)
    }
    const by = actorName(actor)
    m.report = { ...m.report, ...fields, status: submit ? 'soumis' : 'brouillon' }
    if (submit) Object.assign(m.report, { submitted_at: localStamp(), submitted_by: by })
    return save(m, {
      kind: 'compte_rendu',
      by,
      detail: submit ? 'Compte rendu soumis pour validation hiérarchique.' : 'Brouillon du compte rendu enregistré.',
    })
  } catch (e) {
    return fail(e.message)
  }
}
export const saveReportDraft = (missionId, data, actor) => writeReport(missionId, data, actor, false)
export const submitReport = (missionId, data, actor) => writeReport(missionId, data, actor, true)

export function reviewReport(missionId, decision, reason, actor) {
  try {
    allow(actor, 'report_review')
    const m = structuredClone(find(missionId))
    if (m.report?.status !== 'soumis') return fail('Aucun compte rendu en attente de validation.')
    const why = String(reason || '').trim()
    if (decision === 'refuser' && why.length < MIN_REASON) return fail(`Motif de refus obligatoire (${MIN_REASON} caractères minimum).`)
    if (!['valider', 'refuser'].includes(decision)) return fail('Décision inconnue.')
    const by = actorName(actor)
    const ok = decision === 'valider'
    m.report = { ...m.report, status: ok ? 'valide' : 'refuse', reviewed_at: localStamp(), reviewed_by: by, refusal_reason: ok ? '' : why }
    return save(m, { kind: ok ? 'validation' : 'refus', by, detail: ok ? 'Compte rendu validé.' : `Compte rendu refusé — Motif : ${why}` })
  } catch (e) {
    return fail(e.message)
  }
}

// Affectations de démonstration : missions commencées entièrement équipées,
// une mission planifiée sur deux partiellement préparée. Attribution gloutonne
// qui respecte les mêmes règles de disponibilité que l'interface.
;(function seedAssignments() {
  for (const m of [...store].sort((a, b) => a.start_at.localeCompare(b.start_at))) {
    if (m.status === 'annulee') continue
    const started = ['en_cours', 'suspendue', 'terminee'].includes(m.status)
    if (!started && m.id % 2) continue
    const freeAgents = personnelAvailability(m.id)
    const team = ROSTER.filter((a) => a.unit === m.unit && freeAgents[a.id].state === 'free').slice(0, started ? 6 : 2)
    m.personnel = team.map((a, k) => ({ agent_id: a.id, role: k === 0 ? 'Chef de mission' : FUNCTIONS[Math.min(k, 7)] }))
    if (team[0] && started) {
      m.chief_id = team[0].id
      m.chief = agentName(team[0])
    } else m.personnel = m.personnel.map((p) => (p.role === 'Chef de mission' ? { ...p, role: 'Chef de groupe' } : p))
    const freeCars = vehicleAvailability(m.id)
    m.vehicle_ids = FLEET.filter((v) => v.unit === m.unit && freeCars[v.id].state === 'free')
      .slice(0, started ? 2 : 1)
      .map((v) => v.id)
    m.materials = m.equipment
      .map((name) => CATALOG.find((c) => c.name === name))
      .filter(Boolean)
      .map((item) => {
        const planned = Math.max(1, Math.min(item.stock, Math.round(Number(m.staff) / (item.stock > 100 ? 1 : 20))))
        const assigned = started ? Math.min(planned, materialAvailable(m.id, item.id)) : 0
        return { item_id: item.id, planned, assigned, condition: 'bon' }
      })
  }
})()
