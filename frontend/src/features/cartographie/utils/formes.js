// Formes de la palette : la place de chaque agent, en points sur une grille de 40.
const rang = (n, y, x0 = 6, x1 = 34) => Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * i) / (n - 1), y])

export const FORMES = [
  { cle: 'ligne', nom: 'Ligne', points: rang(5, 20) },
  { cle: 'double_ligne', nom: 'Double ligne', points: [...rang(5, 14), ...rang(5, 26)] },
  { cle: 'colonne', nom: 'Colonne', points: rang(5, 20).map(([a, b]) => [b, a]) },
  { cle: 'echelon', nom: 'Échelon', points: rang(5, 0).map(([a]) => [a, 40 - a]) },
  { cle: 'v', nom: 'V', points: [[6, 8], [13, 20], [20, 32], [27, 20], [34, 8]] },
  { cle: 'u', nom: 'U', points: [[8, 8], [8, 20], [8, 32], [20, 32], [32, 32], [32, 20], [32, 8]] },
  { cle: 'carre', nom: 'Carré', points: [[8, 8], [20, 8], [32, 8], [32, 20], [32, 32], [20, 32], [8, 32], [8, 20]] },
  {
    cle: 'demi_cercle',
    nom: 'Demi-cercle',
    points: Array.from({ length: 7 }, (_, i) => [20 - 14 * Math.cos((i * Math.PI) / 6), 27 - 14 * Math.sin((i * Math.PI) / 6)]),
  },
]

const COTE = 24 // mètres : côté de la grille au sol, à l'échelle des modèles grossis deux fois
const METRES_PAR_DEGRE = 111195

// Position de chaque agent d'une forme centrée en `ou`, orientée comme à l'écran (`cap` de la carte, en degrés).
export function disposer(points, ou, cap = 0) {
  const a = (cap * Math.PI) / 180
  return points.map(([x, y]) => {
    const droite = (x / 40 - 0.5) * COTE
    const haut = (0.5 - y / 40) * COTE
    const est = droite * Math.cos(a) + haut * Math.sin(a)
    const nord = haut * Math.cos(a) - droite * Math.sin(a)
    return { lat: ou.lat + nord / METRES_PAR_DEGRE, lng: ou.lng + est / (METRES_PAR_DEGRE * Math.cos((ou.lat * Math.PI) / 180)) }
  })
}
