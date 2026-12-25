// Référentiels du module « Gestion des missions » (listes de choix, libellés,
// couleurs sémantiques, transitions de statut).
// Intégration backend : ces listes pourront venir d'un endpoint de « choices » ;
// les pages ne lisent que ce fichier (via missionsService).

export const MISSION_TYPES = [
  { value: 'securisation_evenement', label: "Sécurisation d'événement", short: 'Événement' },
  { value: 'surveillance_frontaliere', label: 'Surveillance frontalière', short: 'Frontalière' },
  { value: 'maintien_ordre', label: "Maintien de l'ordre public", short: 'Ordre public' },
  { value: 'assistance_populations', label: 'Assistance aux populations', short: 'Assistance' },
  { value: 'escorte', label: 'Escorte et convoi', short: 'Escorte & convoi' },
  { value: 'protection_site', label: 'Protection de site sensible', short: 'Site sensible' },
  { value: 'patrouille_rurale', label: 'Patrouille rurale', short: 'Patrouille rurale' },
  { value: 'secours_catastrophe', label: 'Secours en catastrophe naturelle', short: 'Secours' },
]

export const MISSION_STATUSES = [
  { value: 'planifiee', label: 'Planifiée' },
  { value: 'en_attente_validation', label: 'En attente de validation' },
  { value: 'validee', label: 'Validée' },
  { value: 'en_cours', label: 'En cours' },
  { value: 'suspendue', label: 'Suspendue' },
  { value: 'terminee', label: 'Terminée' },
  { value: 'annulee', label: 'Annulée' },
]
export const statusLabel = (v) => MISSION_STATUSES.find((s) => s.value === v)?.label || v
// Couleurs sémantiques des statuts (badges).
export const STATUS_COLORS = {
  planifiee: '#527f89',
  en_attente_validation: '#c59a3d',
  validee: '#2f67a8',
  en_cours: '#d8783e',
  suspendue: '#9a5bb0',
  terminee: '#398466',
  annulee: '#718198',
  brouillon: '#718198',
  soumis: '#c59a3d',
  valide: '#398466',
  refuse: '#d65353',
}

export const MISSION_UNITS = [
  "1er Groupe d'Intervention Rapide — Rabat",
  "Compagnie Mobile d'Intervention — Casablanca",
  'Commandement Provincial — Agadir Ida-Outanane',
  "Groupe d'Intervention — Guelmim",
  'Commandement Provincial — Laâyoune',
  'Escadron Saharien — Dakhla',
  'Commandement Provincial — Errachidia',
  'Unité Mobile — Zone Sud',
  'Commandement Provincial — Al Haouz',
]

export const MISSION_PRIORITIES = ['basse', 'normale', 'haute', 'urgente']

export const REQUESTING_AUTHORITIES = [
  "Ministère de l'Intérieur — Inspection Générale des Forces Auxiliaires",
  'Commandement de la Zone Sud des Forces Auxiliaires',
  'Wali de la région',
  'Gouverneur de la province ou préfecture',
  "Pacha / Caïd de l'autorité locale",
  'Protection Civile — commandement régional',
]

export const VEHICLE_TYPES = [
  { value: 'tout_terrain', label: 'Véhicule tout-terrain 4x4' },
  { value: 'transport_troupes', label: 'Camion de transport de troupes' },
  { value: 'commandement', label: 'Véhicule de commandement' },
  { value: 'ambulance', label: 'Ambulance' },
  { value: 'citerne', label: 'Camion-citerne' },
  { value: 'minibus', label: 'Minibus' },
]

export const EQUIPMENT = [
  'Radios portatives',
  'Gilets pare-balles',
  'Équipements de maintien de l’ordre',
  'Jumelles de vision nocturne',
  'Trousses de premiers secours',
  'Groupe électrogène',
  'Tentes et couvertures',
  'Drone de surveillance',
]

export const FUNCTIONS = [
  'Chef de mission',
  'Adjoint au chef de mission',
  'Chef de groupe',
  'Responsable transmissions',
  'Responsable logistique',
  'Infirmier',
  'Conducteur',
  'Agent',
]

export const MATERIAL_CONDITIONS = [
  { value: 'bon', label: 'Bon état' },
  { value: 'a_verifier', label: 'À vérifier' },
  { value: 'hors_service', label: 'Hors service' },
]

// Compte rendu vierge (créé au démarrage de la mission).
export const EMPTY_REPORT = {
  status: 'brouillon',
  actual_end_at: '',
  result: '',
  objectives: '',
  objectives_detail: '',
  incidents: [],
  observations: '',
  recommendations: '',
  attachments: [],
  submitted_at: '',
  submitted_by: '',
  reviewed_at: '',
  reviewed_by: '',
  refusal_reason: '',
}

export const STATUS_ACTIONS = {
  soumettre: { from: ['planifiee'], to: 'en_attente_validation', label: 'Soumettre pour validation', kind: 'statut' },
  valider: { from: ['en_attente_validation'], to: 'validee', label: 'Valider la mission', kind: 'validation' },
  refuser: { from: ['en_attente_validation'], to: 'planifiee', label: 'Refuser', kind: 'refus', reason: true },
  demarrer: { from: ['validee'], to: 'en_cours', label: 'Démarrer la mission', kind: 'statut' },
  suspendre: { from: ['en_cours'], to: 'suspendue', label: 'Suspendre', kind: 'statut', reason: true },
  reprendre: { from: ['suspendue'], to: 'en_cours', label: 'Reprendre', kind: 'statut' },
  cloturer: { from: ['en_cours'], to: 'terminee', label: 'Clôturer la mission', kind: 'statut', confirm: true },
  annuler: {
    from: ['planifiee', 'en_attente_validation', 'validee', 'en_cours', 'suspendue'],
    to: 'annulee',
    label: 'Annuler la mission',
    kind: 'statut',
    reason: true,
    confirm: true,
  },
}
export const REPORT_STATUSES = [
  { value: 'brouillon', label: 'Brouillon' },
  { value: 'soumis', label: 'Soumis pour validation' },
  { value: 'valide', label: 'Validé' },
  { value: 'refuse', label: 'Refusé' },
]
export const OBJECTIVE_LEVELS = [
  { value: 'atteints', label: 'Atteints' },
  { value: 'partiels', label: 'Partiellement atteints' },
  { value: 'non_atteints', label: 'Non atteints' },
]
export const INCIDENT_LEVELS = [
  { value: 'faible', label: 'Faible' },
  { value: 'modere', label: 'Modéré' },
  { value: 'eleve', label: 'Élevé' },
  { value: 'critique', label: 'Critique' },
]
export const MIN_REASON = 5
