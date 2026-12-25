// Jeu de données fictif du module « Gestion des missions ».
// Généré de façon déterministe (30 missions, 108 agents, 63 véhicules, 8 articles).
// À supprimer lors du branchement sur l'API : seul missionsService.js l'importe.

import { MISSION_UNITS, REQUESTING_AUTHORITIES, EQUIPMENT, EMPTY_REPORT } from '../referentials.js'
import { localStamp, shift } from '../time.js'

// [référence, intitulé, type, unité (index), lieu, effectif, début, fin, statut]
export const ROWS = [
  ['FA-2026-001', 'Sécurisation du Marathon international de Marrakech', 'securisation_evenement', 8, 'Marrakech', 220, '2026-01-25', '2026-01-25', 'terminee'],
  ['FA-2026-004', 'Surveillance du littoral nord — secteur Tarfaya', 'surveillance_frontaliere', 4, 'Tarfaya', 45, '2026-02-03', '2026-03-03', 'terminee'],
  ['FA-2026-007', 'Escorte du convoi humanitaire vers Tata', 'escorte', 7, 'Tata', 30, '2026-02-18', '2026-02-20', 'terminee'],
  ['FA-2026-011', 'Renfort ordre public — Salon International de l\'Agriculture', 'maintien_ordre', 2, 'Meknès', 160, '2026-04-20', '2026-04-27', 'terminee'],
  ['FA-2026-015', 'Patrouilles rurales — oasis de Tafilalet', 'patrouille_rurale', 6, 'Erfoud', 24, '2026-05-02', '2026-05-30', 'terminee'],
  ['FA-2026-019', 'Assistance aux populations — vague de chaleur Souss', 'assistance_populations', 2, 'Taroudant', 60, '2026-07-08', '2026-07-21', 'terminee'],
  ['FA-2026-022', 'Protection du complexe portuaire Tanger Med', 'protection_site', 1, 'Tanger', 80, '2026-07-01', '2026-09-30', 'terminee'],
  ['FA-2026-026', 'Sécurisation du Moussem de Tan-Tan', 'securisation_evenement', 3, 'Tan-Tan', 140, '2026-08-12', '2026-08-18', 'terminee'],
  ['FA-2026-029', 'Secours — crues de l\'oued Noun', 'secours_catastrophe', 3, 'Guelmim', 95, '2026-09-14', '2026-09-22', 'terminee'],
  ['FA-2026-031', 'Escorte de matériel électoral — Dakhla-Oued Ed-Dahab', 'escorte', 5, 'Dakhla', 36, '2026-09-08', '2026-09-10', 'annulee'],
  ['FA-2026-034', 'Surveillance frontalière — axe Guerguerat', 'surveillance_frontaliere', 5, 'Guerguerat', 70, '2026-10-01', '2027-03-31', 'en_cours'],
  ['FA-2026-036', 'Protection de la centrale solaire Noor', 'protection_site', 6, 'Ouarzazate', 55, '2026-10-15', '2027-01-15', 'en_cours'],
  ['FA-2026-038', 'Assistance hivernale — villages du Haut Atlas', 'assistance_populations', 8, 'Imlil', 85, '2026-12-01', '2027-02-28', 'en_cours'],
  ['FA-2026-040', 'Maintien de l\'ordre — Coupe d\'Afrique des Nations, Rabat', 'maintien_ordre', 0, 'Rabat', 320, '2026-12-20', '2027-01-18', 'en_cours'],
  ['FA-2026-041', 'Patrouilles rurales — province de Zagora', 'patrouille_rurale', 6, 'Zagora', 28, '2026-12-10', '2027-01-10', 'suspendue'],
  ['FA-2026-042', 'Sécurisation des fêtes de fin d\'année — corniche', 'securisation_evenement', 1, 'Casablanca', 190, '2026-12-22', '2027-01-02', 'en_cours'],
  ['FA-2026-043', 'Surveillance du littoral — secteur Boujdour', 'surveillance_frontaliere', 4, 'Boujdour', 40, '2026-11-15', '2027-02-15', 'en_cours'],
  ['FA-2026-044', 'Escorte de convoi logistique Laâyoune–Smara', 'escorte', 4, 'Smara', 32, '2026-12-23', '2026-12-26', 'en_cours'],
  ['FA-2026-045', 'Secours — enneigement col du Tichka', 'secours_catastrophe', 8, 'Col du Tizi n\'Tichka', 50, '2026-12-28', '2027-01-08', 'validee'],
  ['FA-2026-046', 'Protection du site de dessalement d\'Agadir', 'protection_site', 2, 'Agadir', 46, '2027-01-02', '2027-06-30', 'en_attente_validation'],
  ['FA-2026-047', 'Sécurisation du Festival des Nomades', 'securisation_evenement', 6, 'M\'Hamid El Ghizlane', 75, '2027-03-12', '2027-03-15', 'planifiee'],
  ['FA-2026-048', 'Maintien de l\'ordre — finale CAN, Grand stade', 'maintien_ordre', 1, 'Casablanca', 450, '2027-01-18', '2027-01-18', 'validee'],
  ['FA-2026-049', 'Patrouilles rurales — douars de Chichaoua', 'patrouille_rurale', 8, 'Chichaoua', 22, '2027-01-05', '2027-02-05', 'en_attente_validation'],
  ['FA-2026-050', 'Assistance aux populations — campagne médicale Tata', 'assistance_populations', 7, 'Tata', 34, '2027-01-20', '2027-01-27', 'planifiee'],
  ['FA-2026-051', 'Escorte de convoi humanitaire — Bir Gandouz', 'escorte', 5, 'Bir Gandouz', 30, '2027-02-02', '2027-02-04', 'planifiee'],
  ['FA-2026-052', 'Surveillance frontalière — secteur Figuig', 'surveillance_frontaliere', 6, 'Figuig', 60, '2027-01-10', '2027-04-10', 'planifiee'],
  ['FA-2026-053', 'Exercice secours séisme — Al Haouz', 'secours_catastrophe', 8, 'Amizmiz', 120, '2027-02-16', '2027-02-18', 'planifiee'],
  ['FA-2026-054', 'Sécurisation du Moussem de Sidi Ahmed Ou Moussa', 'securisation_evenement', 2, 'Tazeroualt', 110, '2027-08-20', '2027-08-24', 'planifiee'],
  ['FA-2026-055', 'Protection de l\'aéroport Laâyoune Hassan Ier', 'protection_site', 4, 'Laâyoune', 38, '2027-01-01', '2027-03-31', 'planifiee'],
  ['FA-2026-056', 'Renfort ordre public — visite officielle', 'maintien_ordre', 0, 'Rabat', 180, '2026-12-15', '2026-12-15', 'annulee'],
]

// ---------------------------------------------------------------------------
// Détails fictifs des missions de démonstration (étape 4).
// Générés de façon déterministe à partir de ROWS : localisation officielle,
// encadrement, logistique, documents, compte rendu et historique.

// lieu -> [code région, région, code province, préfecture/province, commune]
const LOCS = {
  "Marrakech": ["MA-07", "Marrakech-Safi", "07.351", "Préfecture de Marrakech", "Marrakech"],

  "Tarfaya": ["MA-11", "Laâyoune-Sakia El Hamra", "11.537", "Province de Tarfaya", "Tarfaya"],

  "Tata": ["MA-09", "Souss-Massa", "09.551", "Province de Tata", "Tata"],

  "Meknès": ["MA-03", "Fès-Meknès", "03.061", "Préfecture de Meknès", "Meknès"],

  "Erfoud": ["MA-08", "Drâa-Tafilalet", "08.201", "Province d'Errachidia", "Arfoud"],

  "Taroudant": ["MA-09", "Souss-Massa", "09.541", "Province de Taroudant", "Taroudant"],

  "Tanger": ["MA-01", "Tanger-Tétouan-Al Hoceima", "01.511", "Préfecture de Tanger-Assilah", "Tanger"],

  "Tan-Tan": ["MA-10", "Guelmim-Oued Noun", "10.521", "Province de Tan-Tan", "Tan-Tan"],

  "Guelmim": ["MA-10", "Guelmim-Oued Noun", "10.261", "Province de Guelmim", "Guelmim"],

  "Dakhla": ["MA-12", "Dakhla-Oued Ed-Dahab", "12.391", "Province de Oued Ed-Dahab", "Dakhla"],

  "Guerguerat": ["MA-12", "Dakhla-Oued Ed-Dahab", "12.066", "Province d'Aousserd", "Bir Gandouz"],

  "Ouarzazate": ["MA-08", "Drâa-Tafilalet", "08.401", "Province de Ouarzazate", "Ouarzazate"],

  "Imlil": ["MA-07", "Marrakech-Safi", "07.041", "Province de Al Haouz", "Asni"],

  "Rabat": ["MA-04", "Rabat-Salé-Kénitra", "04.421", "Préfecture de Rabat", "Rabat"],

  "Zagora": ["MA-08", "Drâa-Tafilalet", "08.587", "Province de Zagora", "Zagora"],

  "Casablanca": ["MA-06", "Casablanca-Settat", "06.141", "Préfecture de Casablanca", "Casablanca"],

  "Boujdour": ["MA-11", "Laâyoune-Sakia El Hamra", "11.121", "Province de Boujdour", "Boujdour"],

  "Smara": ["MA-11", "Laâyoune-Sakia El Hamra", "11.221", "Province d'Es-Semara", "Es-Semara"],

  "Col du Tizi n'Tichka": ["MA-08", "Drâa-Tafilalet", "08.401", "Province de Ouarzazate", "Telouet"],

  "Agadir": ["MA-09", "Souss-Massa", "09.001", "Préfecture de Agadir Ida-Outanane", "Agadir"],

  "M'Hamid El Ghizlane": ["MA-08", "Drâa-Tafilalet", "08.587", "Province de Zagora", "M'hamid El Ghizlane"],

  "Chichaoua": ["MA-07", "Marrakech-Safi", "07.161", "Province de Chichaoua", "Chichaoua"],

  "Bir Gandouz": ["MA-12", "Dakhla-Oued Ed-Dahab", "12.066", "Province d'Aousserd", "Bir Gandouz"],

  "Figuig": ["MA-02", "L'Oriental", "02.251", "Province de Figuig", "Figuig"],

  "Amizmiz": ["MA-07", "Marrakech-Safi", "07.041", "Province de Al Haouz", "Amizmiz"],

  "Tazeroualt": ["MA-09", "Souss-Massa", "09.581", "Province de Tiznit", "Tiznit"],

  "Laâyoune": ["MA-11", "Laâyoune-Sakia El Hamra", "11.321", "Province de Laayoune", "Laâyoune"],
}

const OBJECTIVES = {
  securisation_evenement: "Assurer la sécurité du public, des accès et des abords pendant toute la durée de l'événement.",
  surveillance_frontaliere: 'Surveiller le secteur, prévenir les franchissements illégaux et signaler toute activité suspecte.',
  maintien_ordre: "Garantir l'ordre public et la fluidité des flux autour du site, en coordination avec la DGSN.",
  assistance_populations: "Porter assistance aux populations touchées : acheminement d'aide, évacuations et soutien logistique.",
  escorte: 'Escorter le convoi et sécuriser l’itinéraire jusqu’à destination.',
  protection_site: "Protéger le site sensible, contrôler les accès et assurer une présence dissuasive permanente.",
  patrouille_rurale: 'Assurer des patrouilles régulières dans les douars et renforcer la présence de l’autorité locale.',
  secours_catastrophe: 'Participer aux opérations de secours, de déblaiement et d’hébergement d’urgence.',
}
const AUTHORITY_BY_TYPE = {
  securisation_evenement: 3,
  surveillance_frontaliere: 1,
  maintien_ordre: 2,
  assistance_populations: 2,
  escorte: 1,
  protection_site: 0,
  patrouille_rurale: 4,
  secours_catastrophe: 5,
}
const VEHICLES_BY_TYPE = {
  securisation_evenement: { transport_troupes: 6, commandement: 1, ambulance: 1 },
  surveillance_frontaliere: { tout_terrain: 10, commandement: 1, citerne: 1 },
  maintien_ordre: { transport_troupes: 12, commandement: 2, minibus: 4 },
  assistance_populations: { tout_terrain: 6, transport_troupes: 3, ambulance: 2 },
  escorte: { tout_terrain: 4, commandement: 1 },
  protection_site: { tout_terrain: 3, minibus: 2 },
  patrouille_rurale: { tout_terrain: 4 },
  secours_catastrophe: { tout_terrain: 8, transport_troupes: 4, ambulance: 3, citerne: 2 },
}
const EQUIPMENT_BY_TYPE = {
  securisation_evenement: [0, 2, 4],
  surveillance_frontaliere: [0, 1, 3, 7],
  maintien_ordre: [0, 1, 2],
  assistance_populations: [0, 4, 5, 6],
  escorte: [0, 1],
  protection_site: [0, 1, 3],
  patrouille_rurale: [0, 4],
  secours_catastrophe: [0, 4, 5, 6],
}
const CHIEFS = [
  'Commandant Youssef Alaoui',
  'Capitaine Rachid Bennani',
  'Commandant Hicham El Idrissi',
  'Capitaine Mustapha Ouazzani',
  'Lieutenant-colonel Driss Tazi',
  'Capitaine Abdelkader Filali',
  'Commandant Karim Lahlou',
]
const RESULT_DONE = 'Mission accomplie : objectifs atteints dans les délais, sans incident majeur.'
const CANCEL_REASON = "Mission annulée sur instruction de l'autorité demandeuse avant le déploiement."
const SUSPEND_REASON = 'Intempéries : routes coupées, déploiement suspendu sur ordre du commandement.'
const PLANNER = 'Cellule de planification'
const INSPECTION = 'Inspection Générale des FA'

export function seedMission([reference, title, type, unit, location, staff, start, end, status], i) {
  const [region, region_name, province, province_name, commune] = LOCS[location]
  const year = start.slice(0, 4)
  const order_ref = `OM-${year}/${String(120 + i * 7).padStart(4, '0')}`
  const started = ['en_cours', 'suspendue', 'terminee'].includes(status)
  const validated = !['planifiee', 'en_attente_validation'].includes(status)
  const chief = CHIEFS[i % CHIEFS.length]
  const incidents =
    started && i % 3 === 0
      ? [
          {
            at: shift(start, 1),
            level: 'faible',
            text: 'Retard d’acheminement d’un véhicule, sans conséquence sur la mission.',
          },
        ]
      : started && i % 3 === 1
        ? [
            { at: shift(start, 0), level: 'modere', text: 'Malaise d’un élément, pris en charge par l’équipe médicale.' },
            { at: shift(start, 2), level: 'faible', text: 'Panne radio temporaire, relais rétabli en 40 minutes.' },
          ]
        : []
  // Préparation datée avant le début prévu, sans jamais dépasser aujourd'hui.
  const today = localStamp().slice(0, 10)
  const base = start < today ? start : today
  const history = [{ at: shift(base, -21), kind: 'creation', by: PLANNER, detail: 'Mission créée.' }]
  if (status !== 'planifiee')
    history.push({ at: shift(base, -16), kind: 'statut', by: PLANNER, detail: 'Planifiée → En attente de validation' })
  const validation = validated ? { by: INSPECTION, at: shift(base, -14) } : null
  if (validated) history.push({ at: validation.at, kind: 'validation', by: INSPECTION, detail: 'En attente de validation → Validée' })
  if (i % 4 === 0) history.push({ at: shift(base, -7), kind: 'modification', by: PLANNER, detail: 'Champs modifiés : effectif prévu, véhicules.' })
  if (started) history.push({ at: start + 'T08:00', kind: 'statut', by: chief, detail: 'Validée → En cours' })
  const suspension = status === 'suspendue' ? { by: 'Commandement régional', at: '2026-12-20T16:30', reason: SUSPEND_REASON } : null
  if (suspension) history.push({ at: suspension.at, kind: 'statut', by: suspension.by, detail: `En cours → Suspendue — Motif : ${SUSPEND_REASON}` })
  const cancellation = status === 'annulee' ? { by: "Autorité demandeuse", at: shift(base, -3), reason: CANCEL_REASON } : null
  if (cancellation) history.push({ at: cancellation.at, kind: 'statut', by: cancellation.by, detail: `Validée → Annulée — Motif : ${CANCEL_REASON}` })
  // Compte rendu : validé pour les missions terminées, brouillon (ou soumis) pour les missions en cours.
  let report = null
  if (status === 'terminee') {
    report = {
      ...EMPTY_REPORT,
      status: 'valide',
      actual_end_at: end + 'T18:00',
      result: RESULT_DONE,
      objectives: 'atteints',
      incidents,
      observations: 'Bonne coordination interservices. Retour d’expérience transmis au commandement.',
      recommendations: 'Maintenir le dispositif de relève et prépositionner le matériel de transmission.',
      attachments: [{ name: 'Compte rendu signé.pdf', type: 'application/pdf', size: 240000 + i * 811 }],
      submitted_at: end + 'T21:00',
      submitted_by: chief,
      reviewed_at: shift(end, 1),
      reviewed_by: INSPECTION,
    }
    history.push(
      { at: report.submitted_at, kind: 'compte_rendu', by: chief, detail: 'Compte rendu soumis pour validation hiérarchique.' },
      { at: report.reviewed_at, kind: 'validation', by: INSPECTION, detail: 'Compte rendu validé.' },
      { at: shift(end, 1).replace('T08:00', 'T09:00'), kind: 'statut', by: INSPECTION, detail: 'En cours → Terminée' },
    )
  } else if (started) {
    report = { ...EMPTY_REPORT, incidents, result: i % 2 ? '' : 'Dispositif en place, situation maîtrisée à ce stade.' }
    if (reference === 'FA-2026-044') {
      Object.assign(report, {
        status: 'soumis',
        actual_end_at: '2026-12-24T07:30',
        result: 'Convoi arrivé à Smara sans incident ; matériel livré et réceptionné.',
        objectives: 'atteints',
        observations: 'Itinéraire sécurisé, bonne coordination avec la Gendarmerie Royale.',
        recommendations: 'Prévoir un véhicule de dépannage supplémentaire sur cet axe.',
        submitted_at: '2026-12-24T08:15',
        submitted_by: chief,
      })
      history.push({ at: report.submitted_at, kind: 'compte_rendu', by: chief, detail: 'Compte rendu soumis pour validation hiérarchique.' })
    }
  }
  return {
    id: i + 1,
    reference,
    title,
    type,
    unit: MISSION_UNITS[unit],
    location,
    staff,
    start_date: start,
    end_date: end,
    status,
    objective: OBJECTIVES[type],
    priority: type === 'secours_catastrophe' ? 'urgente' : ['maintien_ordre', 'surveillance_frontaliere'].includes(type) ? 'haute' : i % 5 === 0 ? 'basse' : 'normale',
    authority: REQUESTING_AUTHORITIES[AUTHORITY_BY_TYPE[type]],
    order_ref,
    region,
    region_name,
    province,
    province_name,
    commune,
    place: location,
    start_at: start + 'T08:00',
    end_at: end + 'T20:00',
    chief,
    chief_id: null,
    personnel: [],
    vehicle_ids: [],
    materials: [],
    vehicles: VEHICLES_BY_TYPE[type],
    equipment: EQUIPMENT_BY_TYPE[type].map((k) => EQUIPMENT[k]),
    equipment_other: '',
    order_file: { name: order_ref.replace('/', '-') + '.pdf', type: 'application/pdf', size: 180000 + i * 4321 },
    attachments:
      i % 3 === 2
        ? []
        : [
            { name: 'Plan de déploiement.pdf', type: 'application/pdf', size: 420000 + i * 999 },
            ...(i % 2 ? [{ name: 'Carte du secteur.png', type: 'image/png', size: 910000 }] : []),
          ],
    notes: i % 2 ? 'Coordination assurée avec les autorités locales.' : '',
    report,
    started_at: started ? start + 'T08:00' : '',
    validation,
    refusal: null,
    suspension,
    cancellation,
    history,
  }
}

// ---------------------------------------------------------------------------
// Effectifs, parc automobile et catalogue de matériel (référentiels d'autres modules à terme).

const GRADES = ['Lieutenant', 'Adjudant-chef', 'Adjudant', 'Sergent-chef', 'Sergent', 'Caporal-chef', 'Caporal', 'Mokhazni']
const FIRST = ['Ahmed', 'Said', 'Mohamed', 'Hassan', 'Omar', 'Brahim', 'Lahcen', 'Abdellah', 'Nabil', 'Khalid', 'Yassine', 'Mounir', 'Hamid', 'Rachid', 'Aziz', 'Youssef', 'Mustapha', 'Driss', 'Jamal', 'Tarik']
const LAST = ['Berrada', 'Ouali', 'Amrani', 'Kabbaj', 'Naciri', 'Ait Lahcen', 'Boutaleb', 'Chraibi', 'Sebti', 'Ennaji', 'Haddou', 'Zerouali', 'Bakkali', 'El Fassi', 'Tahiri', 'Ouhammou', 'Jebli', 'Mansouri', 'Belkadi', 'Aït Ali', 'Benjelloun', 'Lamrani', 'Skalli']

// 12 agents par unité : 108 agents.
export const ROSTER = MISSION_UNITS.flatMap((unit, u) =>
  Array.from({ length: 12 }, (_, k) => {
    const n = u * 12 + k
    return {
      id: n + 1,
      matricule: `FA-${String(40100 + n * 17)}`,
      grade: GRADES[Math.min(GRADES.length - 1, Math.floor(k / 1.6))],
      first_name: FIRST[(n * 7) % FIRST.length],
      last_name: LAST[(n * 5 + u) % LAST.length],
      unit,
    }
  }),
)

const BRANDS = {
  tout_terrain: ['Toyota Land Cruiser', 'Mitsubishi L200'],
  transport_troupes: ['Renault Trucks Midlum', 'Mercedes-Benz Unimog'],
  commandement: ['Toyota Land Cruiser 300'],
  ambulance: ['Volkswagen Crafter ambulance'],
  citerne: ['Mercedes-Benz Actros citerne'],
  minibus: ['Iveco Daily', 'Toyota Hiace'],
}
const FLEET_TYPES = ['tout_terrain', 'tout_terrain', 'transport_troupes', 'commandement', 'ambulance', 'minibus', 'citerne']

// 7 véhicules par unité ; quelques-uns en maintenance.
export const FLEET = MISSION_UNITS.flatMap((unit, u) =>
  FLEET_TYPES.map((type, k) => {
    const n = u * FLEET_TYPES.length + k
    const driver = ROSTER[u * 12 + 6 + (k % 6)]
    return {
      id: n + 1,
      plate: `${1200 + n * 37}-FA-${(u % 9) + 1}`,
      type,
      brand: BRANDS[type][n % BRANDS[type].length],
      driver: `${driver.grade} ${driver.first_name} ${driver.last_name}`,
      unit,
      maintenance: n % 11 === 5,
    }
  }),
)

// Catalogue : reprend la liste EQUIPMENT du formulaire, avec stock global.
export const CATALOG = [
  ['Radios portatives', 'Transmissions', 160],
  ['Gilets pare-balles', 'Protection', 900],
  ['Équipements de maintien de l’ordre', "Maintien de l'ordre", 600],
  ['Jumelles de vision nocturne', 'Optique', 60],
  ['Trousses de premiers secours', 'Secours', 200],
  ['Groupe électrogène', 'Énergie', 14],
  ['Tentes et couvertures', 'Hébergement', 400],
  ['Drone de surveillance', 'Surveillance', 8],
].map(([name, category, stock], i) => ({ id: i + 1, name, category, stock }))

// Coordonnées fictives [lat, lng] des lieux de mission, des unités et des points d'intérêt
// (carte « Monde 2D/3D »). À remplacer par les données géographiques de l'API.
export const LOCATION_COORDS = {
  Marrakech: [31.6295, -7.9811],
  Tarfaya: [27.9395, -12.926],
  Tata: [29.7428, -7.9725],
  Meknès: [33.8935, -5.5479],
  Erfoud: [31.4314, -4.2302],
  Taroudant: [30.4703, -8.877],
  Tanger: [35.7595, -5.834],
  'Tan-Tan': [28.438, -11.103],
  Guelmim: [28.987, -10.0574],
  Dakhla: [23.6848, -15.958],
  Guerguerat: [21.373, -16.953],
  Ouarzazate: [31.048, -6.862],
  Imlil: [31.137, -7.919],
  Rabat: [34.0209, -6.8416],
  Zagora: [30.3324, -5.8384],
  Casablanca: [33.5731, -7.5898],
  Boujdour: [26.1253, -14.4846],
  Smara: [26.7384, -11.6719],
  "Col du Tizi n'Tichka": [31.287, -7.38],
  Agadir: [30.4278, -9.5981],
  "M'Hamid El Ghizlane": [29.824, -5.723],
  Chichaoua: [31.543, -8.766],
  'Bir Gandouz': [21.609, -16.469],
  Figuig: [32.109, -1.229],
  Amizmiz: [31.217, -8.234],
  Tazeroualt: [29.74, -9.43],
  Laâyoune: [27.1253, -13.1625],
}

export const UNIT_SITES = [
  { unit: "1er Groupe d'Intervention Rapide — Rabat", lat: 34.0209, lng: -6.8416 },
  { unit: "Compagnie Mobile d'Intervention — Casablanca", lat: 33.5731, lng: -7.5898 },
  { unit: 'Commandement Provincial — Agadir Ida-Outanane', lat: 30.4278, lng: -9.5981 },
  { unit: "Groupe d'Intervention — Guelmim", lat: 28.987, lng: -10.0574 },
  { unit: 'Commandement Provincial — Laâyoune', lat: 27.1253, lng: -13.1625 },
  { unit: 'Escadron Saharien — Dakhla', lat: 23.6848, lng: -15.958 },
  { unit: 'Commandement Provincial — Errachidia', lat: 31.9314, lng: -4.4244 },
  { unit: 'Unité Mobile — Zone Sud', lat: 29.6974, lng: -9.7316 },
  { unit: 'Commandement Provincial — Al Haouz', lat: 31.351, lng: -7.95 },
]

export const POINTS_OF_INTEREST = [
  { name: 'Port Tanger Med', kind: 'Port', lat: 35.8869, lng: -5.4994 },
  { name: 'Aéroport Mohammed V', kind: 'Aéroport', lat: 33.3675, lng: -7.5899 },
  { name: 'Complexe Prince Moulay Abdellah', kind: 'Stade', lat: 33.96, lng: -6.89 },
  { name: 'Complexe solaire Noor', kind: 'Énergie', lat: 31.048, lng: -6.862 },
  { name: "Port d'Agadir", kind: 'Port', lat: 30.425, lng: -9.633 },
  { name: "Station de dessalement d'Agadir", kind: 'Eau', lat: 30.3, lng: -9.58 },
  { name: 'Aéroport Hassan Ier — Laâyoune', kind: 'Aéroport', lat: 27.1517, lng: -13.2192 },
  { name: 'Port de Dakhla', kind: 'Port', lat: 23.7, lng: -15.93 },
  { name: 'Barrage Al Massira', kind: 'Barrage', lat: 32.47, lng: -7.62 },
  { name: 'Poste frontière de Guerguerat', kind: 'Frontière', lat: 21.36, lng: -16.96 },
]
