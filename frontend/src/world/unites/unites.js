// Unités responsables des missions affichées. Rien n'est copié : la position et le nom viennent de
// /api/teams/, les missions de /api/missions/ (déjà limitées au périmètre de l'utilisateur).
const PRIORITE = ['en_cours', 'suspendue', 'validee', 'en_attente_validation', 'planifiee']

export function unitesResponsables(missions, teams) {
  const equipes = new Map(teams.map((t) => [String(t.id), t]))
  const unites = new Map()
  for (const mission of missions) {
    const equipe = equipes.get(mission.unit_id)
    if (equipe?.latitude == null || equipe.longitude == null) continue
    if (!unites.has(mission.unit_id)) unites.set(mission.unit_id, { id: mission.unit_id, name: equipe.name, lat: equipe.latitude, lng: equipe.longitude, missions: [] })
    unites.get(mission.unit_id).missions.push(mission)
  }
  return [...unites.values()]
}

// Statut affiché par le repère : celui de la mission choisie, sinon le plus engagé de l'unité.
export const statutUnite = ({ missions }, choisie) =>
  (missions.find((m) => m.id === choisie) || [...missions].sort((a, b) => PRIORITE.indexOf(a.status) - PRIORITE.indexOf(b.status))[0]).status
