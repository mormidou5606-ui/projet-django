// Modèles 3D, tous rangés dans public/models. Les clés sont celles du serveur (missions/models/referentiels.py) ; les noms affichés
// viennent de l'API, et la correspondance entre grade et modèle se règle dans l'administration.
// En mètres : `taille`, plus grande dimension ; `sol`, largeur et longueur au sol ; `hauteur`.
// Les fichiers des grades ne contiennent que les insignes : ils se posent sur un corps commun.
// À partir de Lieutenant, le pantalon porte une bande noire sur le côté.
const fichier = (nom) => `/models/${nom}.glb`
const enTenue = (...insignes) => ({ urls: ['corps', ...insignes].map(fichier), taille: 1.83, sol: [0.6, 0.45], hauteur: 1.83 })
export const MODELES = {
  agent: { urls: [fichier('agent')], taille: 1.8, sol: [0.7, 0.5], hauteur: 1.8 },
  fourgon: { urls: [fichier('fourgon')], taille: 5.6, sol: [2.2, 5.6], hauteur: 2.5 },
  sergent: enTenue('sergent'),
  sergent_chef: enTenue('sergent_chef'),
  adjudant: enTenue('adjudant'),
  adjudant_chef: enTenue('adjudant_chef'),
  sous_lieutenant: enTenue('sous_lieutenant'),
  lieutenant: enTenue('lieutenant', 'bande_pantalon'),
  capitaine: enTenue('capitaine', 'bande_pantalon'),
  commandant: enTenue('commandant', 'bande_pantalon'),
  lieutenant_colonel: enTenue('lieutenant_colonel', 'bande_pantalon'),
  colonel: enTenue('colonel', 'bande_pantalon'),
  colonel_major: enTenue('colonel_major', 'bande_pantalon'),
}

// Éléments d'une mission (format de l'API) pour la couche 3D de la carte.
export const pourCarte = (elements, prefixe = '') =>
  (elements || [])
    .filter((e) => MODELES[e.modele])
    .map((e, i) => ({ id: `${prefixe}${i}`, modele: e.modele, nom: e.nom, lat: e.latitude, lng: e.longitude, orientation: e.orientation }))
