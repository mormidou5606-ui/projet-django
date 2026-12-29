// Pays voisins en retrait : une vue satellite éloignée, assombrie et presque sans couleur, est
// préparée une fois puis découpée en tuiles selon voisins.geojson. Le Maroc reste transparent,
// donc en pleine couleur. De près, l'image s'efface au profit de l'aplat `voile` (cadre.js) :
// agrandie, elle serait floue.
import * as ml from 'maplibre-gl'
import { voisinsUrl } from '../utils/cadre.js'

const SATELLITE = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile'
const ZOOM = 5 // au-delà, les voisins ne gagnent aucun détail
const [X0, X1, Y0, Y1] = [12, 18, 10, 15] // tuiles de l'image, un peu plus large que BORNES
const TUILE = 256
const COTE = 512

const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height })

async function assombrir() {
  const image = canvas((X1 - X0 + 1) * TUILE, (Y1 - Y0 + 1) * TUILE)
  const ctx = image.getContext('2d')
  const travaux = []
  for (let x = X0; x <= X1; x++)
    for (let y = Y0; y <= Y1; y++)
      travaux.push(
        fetch(`${SATELLITE}/${ZOOM}/${y}/${x}`)
          .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`Satellite ${r.status}`))))
          .then(createImageBitmap)
          .then((tuile) => ctx.drawImage(tuile, (x - X0) * TUILE, (y - Y0) * TUILE)),
      )
  await Promise.all(travaux)
  const { width, height } = image
  // Mélanges plutôt que `ctx.filter`, absent de Safari.
  for (const [melange, couleur, force] of [
    ['saturation', '#808080', 0.8],
    ['multiply', '#3d5268', 1],
  ]) {
    ctx.globalCompositeOperation = melange
    ctx.globalAlpha = force
    ctx.fillStyle = couleur
    ctx.fillRect(0, 0, width, height)
  }
  return image
}

// Coordonnées Web Mercator de 0 à 1.
const mercator = ([lng, lat]) => {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180)
  return [lng / 360 + 0.5, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]
}
const formes = async () => {
  const { features } = await fetch(voisinsUrl).then((r) => r.json())
  return features.filter((f) => ['mer', 'terre'].includes(f.properties.nature)).map(({ geometry: { type, coordinates }, properties }) => ({
    opacite: properties.opacite,
    anneaux: (type === 'Polygon' ? [coordinates] : coordinates).flat().map((anneau) => anneau.map(mercator)),
  }))
}

let pret
const preparer = () => {
  pret ??= Promise.all([assombrir(), formes()]).catch((e) => {
    pret = undefined // nouvel essai à la prochaine tuile
    throw e
  })
  return pret
}

ml.addProtocol('voisinage', async ({ url }) => {
  const [z, x, y] = url.slice('voisinage://'.length).split('/').map(Number)
  const [image, zones] = await preparer()
  const tuile = canvas(COTE, COTE)
  const ctx = tuile.getContext('2d')
  const n = 2 ** z
  for (const { opacite, anneaux } of zones) {
    ctx.beginPath()
    for (const anneau of anneaux) {
      anneau.forEach(([mx, my], i) => ctx[i ? 'lineTo' : 'moveTo']((mx * n - x) * COTE, (my * n - y) * COTE))
      ctx.closePath()
    }
    ctx.globalAlpha = opacite
    ctx.fill('evenodd')
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-in'
  ctx.imageSmoothingQuality = 'high'
  // Position de l'image assombrie dans cette tuile.
  const k = (COTE * n) / 2 ** ZOOM
  ctx.drawImage(image, X0 * k - x * COTE, Y0 * k - y * COTE, (X1 - X0 + 1) * k, (Y1 - Y0 + 1) * k)
  return { data: await createImageBitmap(tuile) }
})

export const voisinage = {
  source: { type: 'raster', tiles: ['voisinage://{z}/{x}/{y}'], tileSize: COTE, maxzoom: 6, attribution: 'Esri · Maxar · Earthstar Geographics' },
  layer: { id: 'voisinage', type: 'raster', source: 'voisinage', maxzoom: 6.2, paint: { 'raster-fade-duration': 0, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 5.2, 1, 6.2, 0] } },
}
