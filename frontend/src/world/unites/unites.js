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

// Courbe de l'unité à la mission, bombée vers le nord d'un cinquième de la distance.
const PAS = 32
function courbe(a, b) {
  const k = Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180) // un degré de longitude est plus court qu'un degré de latitude
  const [dx, dy] = [(b.lng - a.lng) * k, b.lat - a.lat]
  const sens = dx < 0 ? -1 : 1
  // Point de contrôle : deux fois plus loin que le sommet de la courbe.
  const c = { lng: (a.lng + b.lng) / 2 - (sens * dy * 0.4) / k, lat: (a.lat + b.lat) / 2 + sens * dx * 0.4 }
  return Array.from({ length: PAS + 1 }, (_, i) => {
    const t = i / PAS
    return ['lng', 'lat'].map((axe) => (1 - t) ** 2 * a[axe] + 2 * t * (1 - t) * c[axe] + t ** 2 * b[axe])
  })
}

// Trait entre chaque unité et ses missions placées, dans la couleur du statut ; la mission choisie ressort.
// `agent` : premier élément 3D de la mission, qui remplace son repère de près.
export const liaisons = (unites, couleurs, choisie, modeles = false) => ({
  type: 'FeatureCollection',
  features: unites.flatMap((u) =>
    u.missions
      .filter((m) => m.pos)
      .map((m) => ({
        type: 'Feature',
        properties: { couleur: couleurs[m.status], opacite: !choisie || m === choisie ? 0.9 : 0.2, trait: m === choisie ? 3 : 2, agent: modeles && m.elements?.length ? [m.elements[0].longitude, m.elements[0].latitude] : null },
        geometry: { type: 'LineString', coordinates: courbe(u, m.pos) },
      })),
  ),
})

// Vue 3D : points [lng, lat, altitude] d'un arc dressé à la verticale entre a et b, son sommet au quart de
// la distance. Vu dans son axe (cap : rotation de la carte, en degrés), un arc vertical paraîtrait droit :
// il se penche alors sur le côté, d'autant plus qu'il est aligné avec le regard.
export function elever(a, b, distance, depart = 0, arrivee = 0, cap = 0) {
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180)
  const [dx, dy] = [(b[0] - a[0]) * k, b[1] - a[1]]
  const angle = Math.atan2(dx, dy) - (cap * Math.PI) / 180
  const penche = 0.8 * Math.cos(angle)
  return Array.from({ length: PAS + 1 }, (_, i) => {
    const t = i / PAS
    const h = t * (1 - t)
    return [a[0] + (b[0] - a[0]) * t + (dy * penche * h) / k, a[1] + (b[1] - a[1]) * t - dx * penche * h, depart + (arrivee - depart) * t + h * distance]
  })
}

// Partie visible d'un segment projeté [x, y, w], ou null. De près, un arc sort de l'écran de millions
// de pixels ou passe derrière l'observateur : tracer ses pointillés en entier bloquerait la page.
const BORD = 1.1 // un peu plus large que l'écran
export function couper(a, b) {
  let [debut, fin] = [0, 1]
  for (const cote of [(p) => p[2] - 1e-9, (p) => BORD * p[2] - p[0], (p) => BORD * p[2] + p[0], (p) => BORD * p[2] - p[1], (p) => BORD * p[2] + p[1]]) {
    const [da, db] = [cote(a), cote(b)]
    if (da < 0 && db < 0) return null
    if (da < 0) debut = Math.max(debut, da / (da - db))
    else if (db < 0) fin = Math.min(fin, da / (da - db))
  }
  if (debut >= fin) return null
  const en = (t) => a.map((v, i) => v + (b[i] - v) * t)
  return [debut ? en(debut) : a, fin < 1 ? en(fin) : b]
}

// Statut affiché par le repère : celui de la mission choisie, sinon le plus engagé de l'unité.
export const statutUnite = ({ missions }, choisie) =>
  (missions.find((m) => m.id === choisie) || [...missions].sort((a, b) => PRIORITE.indexOf(a.status) - PRIORITE.indexOf(b.status))[0]).status
