import agentUrl from './agent.glb?url'
import fourgonUrl from './fourgon.glb?url'
import agentImage from './agent.webp'
import fourgonImage from './fourgon.webp'

// Palette de la mission. Les clés sont celles du serveur (maps/models.py, ModeleElement).
// En mètres : `taille`, plus grande dimension ; `sol`, largeur et longueur au sol ; `hauteur`.
export const MODELES = {
  agent: { nom: 'Agent FA', url: agentUrl, image: agentImage, taille: 1.8, sol: [0.7, 0.5], hauteur: 1.8 },
  fourgon: { nom: 'Fourgon FA', url: fourgonUrl, image: fourgonImage, taille: 5.6, sol: [2.2, 5.6], hauteur: 2.5 },
}

// Éléments d'une mission (format de l'API) pour la couche 3D de la carte.
export const pourCarte = (elements, prefixe = '') =>
  (elements || [])
    .filter((e) => MODELES[e.modele])
    .map((e, i) => ({ id: `${prefixe}${i}`, modele: e.modele, lat: e.latitude, lng: e.longitude, orientation: e.orientation }))
