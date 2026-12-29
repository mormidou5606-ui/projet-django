// Service « Gestion des missions » : seul point d'accès aux données des pages.
// Il appelle l'API Django et convertit les formats :
//  - dates : ISO avec fuseau côté API, « AAAA-MM-JJTHH:MM » local côté formulaires ;
//  - erreurs : Error dont le message est affichable, avec `fields` par champ.
// Les règles de gestion et les droits sont appliqués par le serveur. L'interface
// ne fait que lire `rights` et `actions` pour ne proposer que ce qui est permis.

import api, { allPages } from '#shared/api/client.js'
import { toError } from '#shared/api/errors.js'
import { localStamp } from '../utils/time.js'
import { EMPTY_REPORT } from './referentials.js'
import { validateReport } from './missionValidation.js'

export * from './referentials.js'

const BASE = '/missions/'

const call = async (method, path, data, config) => {
  try {
    return (await api.request({ method, url: BASE + path, data, ...config })).data
  } catch (error) {
    throw toError(error)
  }
}
const pages = async (path, params) => {
  try {
    return (await allPages(BASE + path, { params })).data
  } catch (error) {
    throw toError(error)
  }
}

// --- Conversions -----------------------------------------------------------
const local = (iso) => (iso ? localStamp(new Date(iso)) : '')
const instant = (stamp) => (stamp ? new Date(stamp).toISOString() : null)
const decision = (d) => (d ? { ...d, at: local(d.at) } : null)
const text = (v) => (v == null ? '' : String(v))

const reportFromApi = (r) =>
  r && {
    ...EMPTY_REPORT,
    ...r,
    actual_end_at: local(r.actual_end_at),
    objectives: r.objectives || '',
    incidents: r.incidents.map((i) => ({ ...i, at: local(i.at) })),
    submitted_at: local(r.submitted_at),
    reviewed_at: local(r.reviewed_at),
    refusal_reason: r.refusal_reason || '',
  }

export function missionFromApi(m) {
  const start_at = local(m.start_at),
    end_at = local(m.end_at)
  return {
    ...m,
    start_at,
    end_at,
    start_date: start_at.slice(0, 10),
    end_date: end_at.slice(0, 10),
    started_at: local(m.started_at),
    location: m.place,
    unit_id: text(m.unit_id),
    delegate: text(m.delegate),
    authorization_ref: text(m.authorization_ref),
    latitude: m.latitude ?? '',
    longitude: m.longitude ?? '',
    validation: decision(m.validation),
    refusal: decision(m.refusal),
    suspension: decision(m.suspension),
    cancellation: decision(m.cancellation),
    // Absents si l'utilisateur n'a pas accès au volet interne.
    elements: m.elements || [],
    groups: m.groups || [],
    zone: m.zone || [],
    personnel: m.personnel || [],
    assigned_vehicles: m.assigned_vehicles || [],
    materials: m.materials || [],
    order_file: m.order_file || null,
    attachments: m.attachments || [],
    history: (m.history || []).map((h) => ({ ...h, at: local(h.at) })),
    actions: m.actions || [],
    rights: m.rights || [],
    report: m.report ? reportFromApi(m.report) : m.report_status ? { status: m.report_status } : null,
  }
}
const mission = async (...request) => {
  const data = await call(...request)
  return data ? missionFromApi(data) : null
}

const positiveOnly = (vehicles) => Object.fromEntries(Object.entries(vehicles || {}).map(([k, n]) => [k, Number(n)]).filter(([, n]) => n > 0))
const numberOrNull = (v) => (v === '' || v == null ? null : Number(v))
// Champs du formulaire, avec leur conversion vers l'API.
const WRITERS = {
  title: text,
  type: text,
  objective: text,
  priority: text,
  authority: text,
  order_ref: text,
  fondement_emploi: text,
  authorization_ref: text,
  delegate: (v) => v || null,
  confidentialite: text,
  province: text,
  commune: text,
  place: text,
  latitude: numberOrNull,
  longitude: numberOrNull,
  start_at: instant,
  end_at: instant,
  unit_id: numberOrNull,
  chief: text,
  staff: Number,
  elements: (v) => (v || []).map(({ modele, grade, vehicule, latitude, longitude, orientation }) => ({ modele, grade: grade || null, vehicule: vehicule || null, latitude, longitude, orientation })),
  zone: (v) => (v?.length ? v : null),
  vehicles: positiveOnly,
  equipment: (v) => v || [],
  equipment_other: text,
  notes: text,
}
// Champs contrôlés ensemble par le serveur : envoyés ensemble.
const PAIRS = [
  ['province', 'commune'],
  ['latitude', 'longitude'],
]

// Un champ absent du formulaire n'est jamais envoyé : le serveur garde sa valeur.
const writable = (data) => Object.keys(WRITERS).filter((k) => k in data)

export function changedFields(before, after) {
  const changed = new Set(writable(after).filter((k) => JSON.stringify(WRITERS[k](before[k])) !== JSON.stringify(WRITERS[k](after[k]))))
  for (const pair of PAIRS) if (pair.some((k) => changed.has(k))) pair.forEach((k) => changed.add(k))
  return [...changed]
}
const payload = (data, fields) => Object.fromEntries(fields.map((k) => [k, WRITERS[k](data[k])]))

// --- Lecture ---------------------------------------------------------------
// `params` : filtres de l'API, par exemple { group: 'ouverte' }.
export const listMissions = async (params) => (await pages('', params)).map(missionFromApi)

// null si la mission n'existe pas ou se trouve hors du périmètre de l'utilisateur.
export const getMission = (id) =>
  mission('get', `${id}/`).catch((error) => {
    if (error.status === 404) return null
    throw error
  })

export async function loadReferentials() {
  const r = await call('get', 'referentiels/')
  return {
    types: r.types.map((t) => ({ value: t.code, label: t.libelle, short: t.libelle_court, active: t.actif })),
    vehicleTypes: r.vehicle_types.map((t) => ({ value: t.code, label: t.libelle, modele: t.modele, total: t.total, disponibles: t.disponibles })),
    grades: r.grades || [],
    generiques: r.modeles_generiques || [],
    functions: r.functions,
    catalog: r.catalog.map((c) => ({ id: c.id, name: c.designation, category: c.categorie, stock: c.stock_total })),
    units: r.units.map((u) => ({ id: String(u.id), name: u.name, type: u.type })),
    fondements: r.fondements,
    delegates: r.delegates,
    rights: r.rights,
  }
}
export const listAgents = () => pages('agents/')
export const listVehicles = () => pages('vehicules/')
export const loadAvailability = (id) => call('get', `${id}/disponibilites/`)

// --- Documents -------------------------------------------------------------
// Un fichier déjà envoyé ne l'est pas une seconde fois si l'enregistrement est relancé.
const sent = new WeakSet()

async function upload(id, nature, file) {
  if (sent.has(file)) return
  const form = new FormData()
  form.append('nature', nature)
  form.append('fichier', file)
  await call('post', `${id}/documents/`, form)
  sent.add(file)
}
const drop = (id, doc) =>
  call('delete', `${id}/documents/${doc.id}/`).catch((error) => {
    if (error.status !== 404) throw error
  })

// Aligne les pièces du serveur sur la sélection : retraits d'abord, puis envois.
async function syncDocuments(id, nature, before, after) {
  const kept = new Set(after.map((d) => d.id).filter(Boolean))
  for (const doc of before) if (!kept.has(doc.id)) await drop(id, doc)
  for (const file of after) if (!file.id) await upload(id, nature, file)
}
const one = (doc) => (doc ? [doc] : [])
async function syncMissionDocuments(id, before, data) {
  await syncDocuments(id, 'ordre_mission', one(before.order_file), one(data.order_file))
  await syncDocuments(id, 'piece_mission', before.attachments, data.attachments)
}
export const documentPath = (doc) => doc.url.replace(/^\/api/, '')

// --- Écriture --------------------------------------------------------------
// La mission est créée avant l'envoi des fichiers : `warning` signale un envoi manqué.
export async function createMission(data) {
  const created = await mission('post', '', payload(data, writable(data)))
  if (!created) throw new Error('Mission enregistrée hors de votre périmètre.')
  try {
    await syncMissionDocuments(created.id, { order_file: null, attachments: [] }, data)
    return { mission: created, warning: '' }
  } catch (error) {
    return { mission: created, warning: `Pièces jointes non envoyées : ${error.message}` }
  }
}

// Seuls les champs modifiés sont envoyés, avec la version lue : le serveur refuse
// l'enregistrement si quelqu'un d'autre a modifié la mission entre-temps.
export async function updateMission(before, data) {
  const fields = changedFields(before, data)
  if (fields.length) {
    const saved = await mission('patch', `${before.id}/`, { ...payload(data, fields), version: before.version })
    if (!saved) return null
    before.version = saved.version
  }
  await syncMissionDocuments(before.id, before, data)
  return getMission(before.id)
}

export const deleteMission = (id) => call('delete', `${id}/`)

export const changeStatus = (m, action, reason = '') => mission('post', `${m.id}/transitions/`, { action, reason, version: m.version })

export const recordConsultation = (id, data) => mission('post', `${id}/consultation-ministre/`, { ...data, consulte_le: instant(data.consulte_le) })

// --- Affectations ----------------------------------------------------------
export const CHIEF = 'Chef de mission'
export const assignPersonnel = (m, entries) => mission('post', `${m.id}/personnel/`, { entries, version: m.version })
export const updatePersonnel = (m, agent, role) => mission('patch', `${m.id}/personnel/${agent}/`, { role })
export const setChief = (m, agent) => updatePersonnel(m, agent, CHIEF)
export const removePersonnel = (m, agent) => mission('delete', `${m.id}/personnel/${agent}/`)
export const assignVehicles = (m, vehicle_ids) => mission('post', `${m.id}/vehicules/`, { vehicle_ids, version: m.version })
export const removeVehicle = (m, vehicle) => mission('delete', `${m.id}/vehicules/${vehicle}/`)
export const saveMaterial = (m, { item_id, planned, assigned, condition }) =>
  mission('put', `${m.id}/materiel/${item_id}/`, { planned: Number(planned), assigned: Number(assigned), condition })
export const removeMaterial = (m, item) => mission('delete', `${m.id}/materiel/${item}/`)

// --- Compte rendu ----------------------------------------------------------
export const reportEditable = (m) => ['en_cours', 'suspendue'].includes(m.status) && ['brouillon', 'refuse'].includes(m.report?.status)

export async function saveReport(m, data, submit = false) {
  const errors = validateReport(data, m, localStamp(), submit)
  if (Object.keys(errors).length)
    throw Object.assign(new Error(submit ? 'Compte rendu incomplet : corrigez les champs signalés.' : 'Brouillon invalide : corrigez les champs signalés.'), { fields: errors })
  await syncDocuments(m.id, 'piece_compte_rendu', m.report.attachments, data.attachments)
  const { result, objectives, objectives_detail, observations, recommendations } = data
  return mission(
    'put',
    `${m.id}/compte-rendu/`,
    {
      result,
      objectives,
      objectives_detail,
      observations,
      recommendations,
      actual_end_at: instant(data.actual_end_at),
      incidents: data.incidents.map(({ at, level, text: detail }) => ({ at: instant(at), level, text: detail })),
      version: m.report.version,
    },
    { params: submit ? { submit: 1 } : undefined },
  )
}
export const reviewReport = (m, choice, reason) => mission('post', `${m.id}/compte-rendu/revue/`, { decision: choice, reason })

// --- Règles d'affichage ----------------------------------------------------
export const agentName = (a) => `${a.grade} ${a.first_name} ${a.last_name}`
// Une mission terminée ou annulée n'est plus modifiable.
export const isEditable = (m) => !['terminee', 'annulee'].includes(m.status)
// Une mission déjà soumise s'annule, elle ne se supprime pas.
export const isDeletable = (m) => m.status === 'planifiee'
export const vehicleStatus = (v, m) => (v.etat !== 'disponible' ? v.etat : m.status === 'en_cours' ? 'en_mission' : 'disponible')

// Position saisie sur la mission ({ lat, lng }), ou null.
export const missionPosition = (m) => (m.latitude === '' || m.longitude === '' ? null : { lat: m.latitude, lng: m.longitude })

// Place du repère sur la carte : au centre de la zone s'il y en a une, sinon à la position saisie.
export const missionMarker = (m) => (m.zone.length > 2 ? centreZone(m.zone) : missionPosition(m))

// Centre de gravité de la zone. S'il tombe dehors (zone en croissant), milieu de la plus large partie à sa hauteur.
function centreZone(zone) {
  const [x0, y0] = zone[0] // calcul autour d'un point proche : les coordonnées gardent leur précision
  const cotes = zone.map(([x, y], i) => {
    const [x2, y2] = zone[(i + 1) % zone.length]
    return [x - x0, y - y0, x2 - x0, y2 - y0]
  })
  let [aire, sx, sy] = [0, 0, 0]
  for (const [x, y, x2, y2] of cotes) {
    const c = x * y2 - x2 * y
    aire += c
    sx += (x + x2) * c
    sy += (y + y2) * c
  }
  if (!aire) return { lat: y0, lng: x0 }
  let [x, y] = [sx / (3 * aire), sy / (3 * aire)]
  const bords = cotes
    .filter(([, a, , b]) => a > y !== b > y)
    .map(([ax, ay, bx, by]) => ax + ((y - ay) / (by - ay)) * (bx - ax))
    .sort((a, b) => a - b)
  const parties = bords.flatMap((b, i) => (i % 2 ? [[bords[i - 1], b]] : []))
  if (parties.length && !parties.some(([a, b]) => x >= a && x <= b)) {
    const [a, b] = parties.reduce((large, p) => (p[1] - p[0] > large[1] - large[0] ? p : large))
    x = (a + b) / 2
  }
  return { lat: y0 + y, lng: x0 + x }
}

// Paramètres de l'export : les mêmes filtres que la liste affichée.
export const exportParams = ({ term, type, status, unit, from, to }, group, sortie) =>
  Object.fromEntries(Object.entries({ search: term.trim(), type, status, unit, from, to, group, sortie }).filter(([, v]) => v))

// Filtrage côté client : recherche (référence ou intitulé), type, statut,
// unité et période (missions qui chevauchent l'intervalle choisi).
export function filterMissions(rows, { term, type, status, unit, from, to }) {
  const q = normalize(term)
  return rows.filter(
    (m) =>
      (!q || normalize(m.reference).includes(q) || normalize(m.title).includes(q)) &&
      (!type || m.type === type) &&
      (!status || m.status === status) &&
      (!unit || m.unit_id === unit) &&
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
