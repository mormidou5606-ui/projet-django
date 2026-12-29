// Les éléments 3D sont posés au sol et ont une taille en mètres : ils suivent exactement le zoom de la carte.
export const GROSSISSEMENT = 2 // deux fois la taille réelle, sinon un agent resterait illisible sur l'image satellite
export const ZOOM_LIAISON = 13.5 // à partir de là, on est sur le lieu de la mission : le trait vers son unité disparaît
export const ZOOM_VISIBLE = 17 // en dessous, seul le repère de la mission est affiché
export const ZOOM_PRES = 20 // vue rapprochée d'un élément
export const INCLINAISON = 65 // vue rapprochée : de face, et non de dessus
export const ZOOM_MAX = 21

const TERRE = 40075016.686
const rad = (degres) => (degres * Math.PI) / 180

// Largeur et hauteur à l'écran, en pixels, d'un modèle posé au sol.
export function emprise({ sol: [largeur, longueur], hauteur }, lat, zoom, pitch) {
  const parMetre = (GROSSISSEMENT * 512 * 2 ** zoom) / (TERRE * Math.cos(rad(lat)))
  return [Math.max(largeur, longueur / 2) * parMetre, (hauteur * Math.sin(rad(pitch)) + longueur * Math.cos(rad(pitch))) * parMetre]
}

// Zoom suivant quand on clique de trop loin pour poser un élément précisément.
export const approche = (zoom) => Math.min(ZOOM_PRES, zoom + 4)
