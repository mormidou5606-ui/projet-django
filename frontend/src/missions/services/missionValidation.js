// Validation du formulaire « Nouvelle mission », étape par étape.
// Fonctions pures : renvoient { champ: codeErreur }, traduits par la page.

import { DEFAULT_BASIS } from './referentials.js'

export const EMPTY_MISSION = {
  title: '',
  type: '',
  objective: '',
  priority: '',
  authority: '',
  order_ref: '',
  fondement_emploi: DEFAULT_BASIS,
  authorization_ref: '',
  delegate: '',
  confidentialite: 'normal',
  site_id: '',
  region: '',
  province: '',
  commune: '',
  place: '',
  latitude: '',
  longitude: '',
  start_at: '',
  end_at: '',
  unit_id: '',
  chief: '',
  staff: '',
  elements: [],
  zone: [],
  vehicles: {},
  equipment: [],
  equipment_other: '',
  order_file: null,
  attachments: [],
  notes: '',
}

export const STEP_FIELDS = [
  ['title', 'type', 'objective', 'priority', 'authority', 'order_ref', 'fondement_emploi', 'authorization_ref', 'delegate', 'confidentialite'],
  ['region', 'province', 'commune', 'place', 'site_id', 'latitude', 'longitude', 'unit_id', 'chief', 'staff', 'elements', 'zone'],
  ['start_at', 'end_at'],
  ['vehicles', 'equipment', 'equipment_other'],
  ['order_file', 'attachments', 'notes'],
]

// Champs obligatoires dans tous les cas.
const REQUIRED = [
  ['title', 'type', 'objective', 'priority', 'authority', 'order_ref', 'fondement_emploi'],
  ['region', 'province', 'commune', 'place', 'unit_id', 'chief', 'staff'],
]
export const GENERAL_INTERVENTION = 'intervention_generale'
export const EMERGENCY = 'urgence_gouverneur'

export const MAX_FILE_MB = 10
export const MAX_ATTACHMENTS = 10
const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
const MAX_DAYS = 366

// Zone tracée : vrai si deux côtés non voisins se coupent.
export function zoneCroisee(points) {
  const cote = ([ax, ay], [bx, by], [cx, cy]) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax))
  const n = points.length
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const [a, b, c, d] = [points[i], points[i + 1], points[j], points[(j + 1) % n]]
      if (cote(a, b, c) !== cote(a, b, d) && cote(c, d, a) !== cote(c, d, b)) return true
    }
  return false
}

const blank = (v) => !String(v ?? '').trim()

// Un utilisateur sans accès au volet sensible ne voit pas
// l'autorisation ni le site déjà enregistrés : ils ne lui sont pas redemandés.
const concealed = (original, d, key) => original?.access?.sensitive === false && original[key] === d[key]

// original : mission en cours de modification (le début déjà passé reste accepté s'il n'a pas changé).
// siteRequired : le type de mission choisi exige un site protégé.
export function validateStep(step, d, now = new Date(), original = null, siteRequired = false) {
  const e = {}
  const need = (k) => {
    if (blank(d[k])) e[k] = 'required'
  }
  if (step === 0) {
    REQUIRED[0].forEach(need)
    if (d.fondement_emploi === GENERAL_INTERVENTION && !concealed(original, d, 'fondement_emploi')) {
      need('authorization_ref')
      need('delegate')
    }
    if (!e.title && d.title.trim().length < 5) e.title = 'too_short'
    if (!e.objective && d.objective.trim().length < 10) e.objective = 'too_short'
  }
  if (step === 1) {
    REQUIRED[1].forEach(need)
    if (siteRequired && !concealed(original, d, 'type')) need('site_id')
    if (blank(d.latitude) !== blank(d.longitude)) e.latitude = 'both_coordinates'
    else if (!blank(d.latitude) && !(Math.abs(Number(d.latitude)) <= 90 && Math.abs(Number(d.longitude)) <= 180)) e.latitude = 'bad_coordinates'
    if (d.zone.length && d.zone.length < 3) e.zone = 'zone_incomplete'
    else if (zoneCroisee(d.zone)) e.zone = 'zone_crossed'
    const n = Number(d.staff)
    if (!e.staff && (!Number.isInteger(n) || n < 1 || n > 2000)) e.staff = 'staff_range'
    if (!e.staff && n < (original?.personnel?.length || 0)) e.staff = 'staff_below_assigned'
  }
  if (step === 2) {
    need('start_at')
    need('end_at')
    const start = new Date(d.start_at),
      end = new Date(d.end_at)
    // Une urgence peut commencer immédiatement (art. 21 al. 2).
    if (!e.start_at && start < now && d.start_at !== original?.start_at && d.fondement_emploi !== EMERGENCY) e.start_at = 'past'
    if (!e.start_at && !e.end_at) {
      if (end <= start) e.end_at = 'before_start'
      else if ((end - start) / 86400000 > MAX_DAYS) e.end_at = 'too_long'
    }
  }
  if (step === 3) {
    const bad = Object.values(d.vehicles).some((q) => {
      const n = Number(q)
      return q !== '' && (!Number.isInteger(n) || n < 0 || n > 50)
    })
    if (bad) e.vehicles = 'vehicle_range'
  }
  if (step === 4) {
    if (!d.order_file) {
      if (!original) e.order_file = 'required'
    } else if (!FILE_TYPES.includes(d.order_file.type)) e.order_file = 'file_type'
    else if (d.order_file.size > MAX_FILE_MB * 1048576) e.order_file = 'file_size'
    if (d.attachments.length > MAX_ATTACHMENTS) e.attachments = 'too_many'
    else if (d.attachments.some((f) => !FILE_TYPES.includes(f.type))) e.attachments = 'file_type'
    else if (d.attachments.some((f) => f.size > MAX_FILE_MB * 1048576)) e.attachments = 'file_size'
    if (d.notes.length > 1000) e.notes = 'too_long_text'
  }
  return e
}

// Première étape invalide (ou -1) : utilisée par « Enregistrer ».
export function firstInvalidStep(d, now = new Date(), original = null, siteRequired = false) {
  return STEP_FIELDS.findIndex((_, i) => Object.keys(validateStep(i, d, now, original, siteRequired)).length)
}

// ---------------------------------------------------------------------------
// Étape 6 : compte rendu de mission.
export const REPORT_TEXT_MAX = 2000
export const MAX_REPORT_ATTACHMENTS = 10
const LEVELS = ['faible', 'modere', 'eleve', 'critique']
const OBJECTIVES = ['atteints', 'partiels', 'non_atteints']

// full = false : contrôle léger (brouillon) ; true : soumission pour validation.
// now : chaîne locale « AAAA-MM-JJTHH:MM ».
export function validateReport(r, mission, now, full = true) {
  const e = {}
  const begin = mission.started_at || mission.start_at // début réel si la mission a démarré
  const text = (k, min = 0) => {
    const v = String(r[k] ?? '').trim()
    if (v.length > REPORT_TEXT_MAX) e[k] = 'too_long_text'
    else if (full && min && !v) e[k] = 'required'
    else if (full && min && v.length < min) e[k] = 'too_short'
  }
  if (r.actual_end_at) {
    if (r.actual_end_at < begin) e.actual_end_at = 'end_before_start'
    else if (r.actual_end_at > now) e.actual_end_at = 'end_future'
  } else if (full) e.actual_end_at = 'required'
  text('result', 10)
  if (full && !r.objectives) e.objectives = 'required'
  else if (r.objectives && !OBJECTIVES.includes(r.objectives)) e.objectives = 'required'
  if (full && ['partiels', 'non_atteints'].includes(r.objectives) && !String(r.objectives_detail || '').trim())
    e.objectives_detail = 'required'
  text('objectives_detail')
  text('observations', full ? 10 : 0)
  text('recommendations')
  const badIncident = (r.incidents || []).findIndex(
    (x) => !String(x.text || '').trim() || !LEVELS.includes(x.level) || !x.at || x.at < begin || x.at > now,
  )
  if (badIncident >= 0) e.incidents = `incident_${badIncident}`
  const files = r.attachments || []
  if (files.length > MAX_REPORT_ATTACHMENTS) e.attachments = 'too_many'
  else if (files.some((f) => !FILE_TYPES.includes(f.type))) e.attachments = 'file_type'
  else if (files.some((f) => f.size > MAX_FILE_MB * 1048576)) e.attachments = 'file_size'
  return e
}
