// Référentiels du module « Gestion des missions » (listes de choix, libellés,
// couleurs sémantiques, transitions de statut).
// Les listes gérées en base (types, unités, véhicules, fonctions, matériel,
// fondements) viennent de l'API : voir loadReferentials() dans missionsService.

// Libellés de secours, utilisés par la carte sans charger les référentiels.
export const MISSION_TYPES = [
  { value: 'maintien_ordre', label: "Contribution au maintien de l'ordre et de la sécurité publics", short: 'Ordre et sécurité publics' },
  { value: 'assistance_populations', label: 'Aide et assistance aux populations (calamités, catastrophes naturelles)', short: 'Assistance' },
  { value: 'protection_site', label: 'Protection et garde (administrations, établissements publics, locaux)', short: 'Protection et garde' },
  { value: 'autre_mission', label: 'Autre mission confiée dans la limite des compétences', short: 'Autre mission' },
  // Types retirés de la saisie, encore portés par d'anciennes missions.
  { value: 'securisation_evenement', label: "Sécurisation d'événement", short: 'Événement' },
  { value: 'surveillance_frontaliere', label: 'Surveillance frontalière', short: 'Frontalière' },
  { value: 'escorte', label: 'Escorte et convoi', short: 'Escorte & convoi' },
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

// Appellations du Dahir 1.17.71 (art. 16, 17 et 21), sauf le wali et la Protection civile, qu'il ne cite pas.
export const REQUESTING_AUTHORITIES = [
  "Ministre de l'Intérieur",
  'Inspecteur général des Forces Auxiliaires',
  'Wali de la région',
  'Gouverneur de la province ou préfecture',
  'Pacha',
  'Chef de cercle',
  'Chef de district urbain',
  'Caïd',
  'Protection Civile — commandement régional',
]

export const CONFIDENTIALITY = [
  { value: 'normal', label: 'Normale' },
  { value: 'restreint', label: 'Restreinte à la chaîne hiérarchique' },
]
export const CONTACT_MEANS = [
  { value: 'telephone', label: 'Téléphone' },
  { value: 'message', label: 'Message' },
  { value: 'ecrit', label: 'Écrit' },
  { value: 'autre', label: 'Autre' },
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
  regulariser: { from: ['en_cours'], to: 'en_cours', label: 'Régulariser la mission', kind: 'validation' },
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
