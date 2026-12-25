// Droits du module « Gestion des missions » selon le rôle de l'utilisateur.
// Le backend ne connaît que deux rôles (admin, user) : on les traduit ici en
// Commandement (validation, clôture, annulation, suppression) et Opérateur.

export const MISSION_ROLES = {
  commandement: 'Commandement',
  operateur: 'Opérateur',
}

export const missionRole = (user) => (user?.profile?.role === 'admin' ? 'commandement' : 'operateur')

const OPERATOR_RIGHTS = new Set([
  'create',
  'edit',
  'assign',
  'soumettre',
  'demarrer',
  'suspendre',
  'reprendre',
  'report_write',
  'report_submit',
])

// Droits réservés au commandement : delete, valider, refuser, cloturer, annuler, report_review.
export function can(role, right) {
  if (role === 'commandement') return true
  return role === 'operateur' && OPERATOR_RIGHTS.has(right)
}

// Acteur transmis aux fonctions du service (nom affiché dans l'historique + rôle).
export function actorOf(user) {
  return {
    name: [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.username || 'Utilisateur',
    role: missionRole(user),
  }
}
