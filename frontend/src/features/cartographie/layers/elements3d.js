import { MercatorCoordinate } from 'maplibre-gl'
import { Box3, Camera, CircleGeometry, DirectionalLight, Group, HemisphereLight, MathUtils, Matrix4, Mesh, MeshBasicMaterial, Scene, Vector3, Vector4, WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { GROSSISSEMENT, ZOOM_VISIBLE } from '../utils/echelle.js'
import { MODELES } from '../utils/modeles.js'

const RAYON = 6371008.8
const MARGE = 600 // px : un modèle plus loin que cela du bord n'est pas dessiné
const HAUT = new Vector3(0, 1, 0)

export function eclairer(scene) {
  scene.add(new HemisphereLight(0xffffff, 0x8a8f86, 2.6))
  const soleil = new DirectionalLight(0xffffff, 3)
  soleil.position.set(4, 8, 6)
  scene.add(soleil)
}

// Pose le modèle au sol, avec son ombre de contact.
function poser(scene, objet, [largeur, longueur]) {
  const boite = new Box3().setFromObject(objet)
  objet.position.y -= boite.min.y
  const ombre = new Mesh(new CircleGeometry(0.5, 40), new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }))
  ombre.rotation.x = -Math.PI / 2
  ombre.scale.set(largeur * 1.3, longueur * 1.15, 1)
  ombre.position.set((boite.max.x + boite.min.x) / 2, 0.01, (boite.max.z + boite.min.z) / 2)
  scene.add(ombre, objet)
}

// Place un modèle (x vers l'est, y vers le haut, z vers le sud, en mètres) dans le repère de la carte :
// sphère de rayon 1 pour le globe, carré Mercator de côté 1 quand on s'approche.
function placer({ lat, lng }, altitude, globe) {
  const m = new Matrix4()
  const redresser = new Matrix4().makeRotationX(Math.PI / 2)
  if (globe)
    return m
      .makeRotationY(MathUtils.degToRad(lng))
      .multiply(new Matrix4().makeRotationX(-MathUtils.degToRad(lat)))
      .multiply(new Matrix4().makeTranslation(0, 0, 1 + altitude / RAYON))
      .multiply(redresser)
      .scale(new Vector3().setScalar(1 / RAYON))
  const c = MercatorCoordinate.fromLngLat([lng, lat], altitude)
  const s = c.meterInMercatorCoordinateUnits()
  // L'axe y de Mercator va vers le sud.
  return m
    .makeTranslation(c.x, c.y, c.z)
    .scale(new Vector3(s, -s, s))
    .multiply(redresser)
}

// Sur le globe, un point de la face cachée se trouve derrière le plan de l'horizon.
function cache({ lat, lng }, plan) {
  const [a, b] = [MathUtils.degToRad(lat), MathUtils.degToRad(lng)]
  return new Vector4(Math.sin(b) * Math.cos(a), Math.sin(a), Math.cos(b) * Math.cos(a), 1).dot(new Vector4(...plan)) < 0
}

// Couche MapLibre qui dessine les éléments avec Three.js, dans le contexte WebGL de la carte.
export function createElementsLayer() {
  const loader = new GLTFLoader()
  const fichiers = new Map()
  const modeles = new Map()
  const deplaces = new Map()
  const camera = new Camera()
  let carte, renderer
  let elements = []

  // Un fichier commun à plusieurs modèles (le corps des grades) n'est chargé qu'une fois.
  function charger(url) {
    if (!fichiers.has(url)) {
      const fichier = loader.loadAsync(url)
      fichier.catch(() => fichiers.delete(url)) // nouvel essai au prochain affichage
      fichiers.set(url, fichier)
    }
    return fichiers.get(url)
  }
  function modele(cle) {
    if (!modeles.has(cle)) {
      modeles.set(cle, null)
      Promise.all(MODELES[cle].urls.map(charger)).then(
        (parties) => {
          const scene = new Scene()
          eclairer(scene)
          const objet = new Group()
          for (const { scene: partie } of parties) objet.add(partie.clone()) // géométries partagées
          poser(scene, objet, MODELES[cle].sol)
          modeles.set(cle, scene)
          carte?.triggerRepaint()
        },
        () => modeles.delete(cle),
      )
    }
    return modeles.get(cle)
  }

  return {
    id: 'elements-3d',
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, gl) {
      carte = map
      renderer = new WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true })
      renderer.autoClear = false
    },
    onRemove() {
      renderer.dispose()
      carte = null
    },
    setElements(liste) {
      elements = liste.filter((e) => MODELES[e.modele])
      deplaces.clear()
      carte?.triggerRepaint()
    },
    // Position provisoire pendant un glissement, avant l'enregistrement.
    deplacer(id, position) {
      deplaces.set(id, position)
      carte?.triggerRepaint()
    },
    render(gl, { defaultProjectionData }) {
      const { mainMatrix, projectionTransition, clippingPlane } = defaultProjectionData
      if (carte.getZoom() < ZOOM_VISIBLE) return
      const { clientWidth, clientHeight } = carte.getCanvas()
      const principal = new Matrix4().fromArray(mainMatrix)
      const globe = projectionTransition > 0
      const cap = MathUtils.degToRad(carte.getBearing())
      const incline = MathUtils.degToRad(carte.getPitch())
      // Direction de l'observateur : de dessus, on ne voit que le haut du modèle.
      const regard = new Vector3(-Math.sin(cap) * Math.sin(incline), Math.cos(incline), Math.cos(cap) * Math.sin(incline))
      const visibles = elements
        .map((e) => ({ ...e, ...deplaces.get(e.id) }))
        .filter((e) => !globe || !cache(e, clippingPlane))
        .map((e) => ({ ...e, ...carte.project([e.lng, e.lat]) }))
        .filter(({ x, y }) => x > -MARGE && y > -MARGE && x < clientWidth + MARGE && y < clientHeight + MARGE)
        .sort((a, b) => a.y - b.y)
      renderer.resetState()
      for (const e of visibles) {
        const scene = modele(e.modele)
        if (!scene) continue
        const { taille } = MODELES[e.modele]
        const altitude = carte.queryTerrainElevation([e.lng, e.lat]) || 0
        // Orientation 0 : de face pour l'observateur, même quand la carte tourne.
        const lacet = -cap - MathUtils.degToRad(e.orientation)
        const vers = regard.clone().applyAxisAngle(HAUT, -lacet)
        const p = camera.projectionMatrix
        p.copy(principal)
          .multiply(placer(e, altitude, globe))
          .multiply(new Matrix4().makeRotationAxis(HAUT, lacet))
          .scale(new Vector3().setScalar(GROSSISSEMENT))
        // Profondeur recalculée sur la taille du modèle : celle de la carte est trop grossière pour lui.
        const n = -p.elements[15] / (taille * 1.5)
        p.elements[2] = vers.x * n
        p.elements[6] = vers.y * n
        p.elements[10] = vers.z * n
        p.elements[14] = 0
        // Three.js calcule les reflets depuis la position de la caméra.
        camera.position.copy(vers).multiplyScalar(1000)
        p.multiply(new Matrix4().makeTranslation(camera.position))
        // Chaque élément passe devant la carte et devant ceux qui sont plus loin.
        renderer.clearDepth()
        renderer.render(scene, camera)
      }
    },
  }
}
