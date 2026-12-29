// Outils de zone. Quel que soit l'outil, une zone est enregistrée comme une liste de points
// [lng, lat] : même format que la zone polygonale, donc même contrôle par le serveur.

export const MAX_POINTS = 100 // même limite que le serveur
export const MAX_POIGNEES = 12 // au-delà, la zone se déplace d'un bloc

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

export const OUTILS_ZONE = [
  { zone: 'polygone', nom: 'Zone polygonale', aide: 'Cliquez les points autour du secteur, puis le premier point pour fermer' },
  { zone: 'cercle', nom: 'Zone circulaire', aide: 'Appuyez au centre, puis glissez jusqu’au bord.' },
  { zone: 'rectangle', nom: 'Zone rectangulaire', aide: 'Appuyez sur un coin, puis glissez jusqu’au coin opposé.' },
  { zone: 'libre', nom: 'Zone libre', aide: 'Gardez appuyé et dessinez le contour.' },
]

const rond = (n) => Number(n.toFixed(7))
const echelle = (lat) => Math.cos((lat * Math.PI) / 180)

export function cercle([lng, lat], [lng2, lat2], points = 48) {
  const k = echelle(lat)
  const rayon = Math.hypot((lng2 - lng) * k, lat2 - lat)
  return Array.from({ length: points }, (_, i) => {
    const a = (i / points) * 2 * Math.PI
    return [rond(lng + (rayon * Math.cos(a)) / k), rond(lat + rayon * Math.sin(a))]
  })
}

export const rectangle = ([x1, y1], [x2, y2]) => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
]

// Tracé à main levée : Douglas-Peucker, de plus en plus grossier jusqu'à la limite de points.
export function alleger(chemin, max = 60) {
  const k = echelle(chemin[0][1])
  const ecart = ([px, py], [ax, ay], [bx, by]) => {
    const [dx, dy, ex, ey] = [(bx - ax) * k, by - ay, (px - ax) * k, py - ay]
    const longueur = dx * dx + dy * dy
    const t = longueur ? Math.max(0, Math.min(1, (ex * dx + ey * dy) / longueur)) : 0
    return Math.hypot(ex - t * dx, ey - t * dy)
  }
  const reduire = (pts, seuil) => {
    if (pts.length < 3) return pts
    let [loin, d] = [0, 0]
    for (let i = 1; i < pts.length - 1; i++) {
      const e = ecart(pts[i], pts[0], pts.at(-1))
      if (e > d) [loin, d] = [i, e]
    }
    return d <= seuil ? [pts[0], pts.at(-1)] : [...reduire(pts.slice(0, loin + 1), seuil).slice(0, -1), ...reduire(pts.slice(loin), seuil)]
  }
  const [xs, ys] = [chemin.map((p) => p[0] * k), chemin.map((p) => p[1])]
  let seuil = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 200
  let points = reduire(chemin, seuil)
  while (points.length > max) points = reduire(chemin, (seuil *= 1.5))
  return points
}

// Zone dessinée en glissant, du premier au dernier point du geste.
export function tracer(zone, chemin) {
  if (chemin.length < 2) return []
  if (zone === 'cercle') return cercle(chemin[0], chemin.at(-1))
  if (zone === 'rectangle') return rectangle(chemin[0], chemin.at(-1))
  return alleger(chemin)
}

// Ajoute un point à la suite ou, si les côtés se croisaient, entre les deux points où le détour est le plus court.
export function ajouter(points, p) {
  const suite = [...points, p]
  if (!zoneCroisee(suite)) return suite
  const k = echelle(p[1])
  const longueur = (a, b) => Math.hypot((a[0] - b[0]) * k, a[1] - b[1])
  const places = points.map((a, i) => {
    const b = points[(i + 1) % points.length]
    return { detour: longueur(a, p) + longueur(p, b) - longueur(a, b), zone: points.toSpliced(i + 1, 0, p) }
  })
  return places.sort((a, b) => a.detour - b.detour).find(({ zone }) => !zoneCroisee(zone))?.zone || suite
}

export function milieu(points) {
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])]
  return { lng: rond((Math.min(...xs) + Math.max(...xs)) / 2), lat: rond((Math.min(...ys) + Math.max(...ys)) / 2) }
}
export const decaler = (points, dx, dy) => points.map(([x, y]) => [rond(x + dx), rond(y + dy)])

// Contour fermé dès trois points ; avant, une simple ligne.
export const contourZone = (points) =>
  points.length < 2
    ? { type: 'FeatureCollection', features: [] }
    : { type: 'Feature', properties: {}, geometry: points.length < 3 ? { type: 'LineString', coordinates: points } : { type: 'Polygon', coordinates: [[...points, points[0]]] } }

// Rang du dernier point cliqué encore présent : il a pu être placé entre deux autres.
export const dernierClic = (zone, clics) => {
  const p = clics.findLast((k) => zone.some((q) => q[0] === k[0] && q[1] === k[1]))
  return p ? zone.findIndex((q) => q[0] === p[0] && q[1] === p[1]) : zone.length - 1
}
