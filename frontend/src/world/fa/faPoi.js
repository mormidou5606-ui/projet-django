// Couche POI des Forces Auxiliaires : modèle, lecture GeoJSON et filtres.
// Aucune coordonnée n'est déduite : un site sans position publique garde
// geometry = null et n'apparaît que dans la liste.
import { contains } from '../../geo/math.js'
import areas from '../../assets/morocco_regions.json' with { type: 'json' }
import regionLabels from '../../assets/region_labels.json' with { type: 'json' }

export const FA_CATEGORIES = [
  { value: 'inspection', label: 'Inspections générales', color: '#173f2c' },
  { value: 'commandement', label: 'Commandements régionaux', color: '#1d4e89' },
  { value: 'administration', label: 'Administrations provinciales et préfectorales', color: '#6b4fa0' },
  { value: 'unite', label: 'Unités, casernes et postes', color: '#5b6321' },
  { value: 'formation', label: 'Centres de formation', color: '#b45309' },
  { value: 'service', label: 'Services administratifs et sociaux', color: '#0f766e' },
  { value: 'sante', label: 'Établissements de santé', color: '#b91c1c' },
  { value: 'social', label: 'Infrastructures sociales', color: '#9d3c72' },
]
export const FA_STATUS = { verifie: 'Vérifié', a_verifier: 'À vérifier' }
export const FA_MAX_BYTES = 5 * 1024 * 1024
export const faCategory = (value) => FA_CATEGORIES.find((c) => c.value === value)

const fold = (s) =>
  String(s ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const byName = (a, b) => a.localeCompare(b, 'fr')

function regionAt(lat, lng) {
  const found = areas.features.find((f) => contains(f.geometry, [lat, lng]))
  return found ? regionLabels[Number(found.properties.shapeISO.slice(3)) - 1]?.name || '' : ''
}

function position(geometry) {
  if (geometry === null) return { lat: null, lng: null }
  const [lng, lat] = (geometry?.type === 'Point' && geometry.coordinates) || []
  // Emprise large du Maroc : détecte surtout les latitudes/longitudes inversées.
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 20 || lat > 37 || lng < -18 || lng > 0) return null
  return { lat, lng }
}

function readFeature(feature) {
  const p = feature?.properties || {}
  const nom = text(p.nom, 200)
  if (!nom) return { error: 'nom manquant' }
  if (!faCategory(p.categorie)) return { error: `catégorie inconnue (${nom})` }
  const source = text(p.source, 300)
  if (!source) return { error: `source manquante (${nom})` }
  const statut = p.statut ?? 'a_verifier'
  if (!Object.hasOwn(FA_STATUS, statut)) return { error: `statut inconnu (${nom})` }
  const pos = position(feature.geometry)
  if (!pos) return { error: `position invalide ou hors du Maroc (${nom})` }
  const url = text(p.source_url, 500)
  return {
    poi: {
      ...(Number.isInteger(p.pk) ? { pk: p.pk } : {}),
      id: String(feature.id ?? '').slice(0, 120) || fold([nom, p.categorie, pos.lat, pos.lng].join('-')).replace(/[^a-z0-9.]+/g, '-'),
      nom,
      categorie: p.categorie,
      region: text(p.region, 100) || (pos.lat === null ? '' : regionAt(pos.lat, pos.lng)),
      province: text(p.province, 100),
      commune: text(p.commune, 100),
      ...pos,
      description: text(p.description, 2000),
      source,
      source_url: /^https?:\/\//i.test(url) ? url : '',
      statut,
    },
  }
}

// Lit une FeatureCollection : les entrées invalides sont écartées et signalées.
export function parseFaGeoJSON(data) {
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features)) throw new Error('Le fichier n’est pas une FeatureCollection GeoJSON.')
  const pois = [],
    errors = []
  data.features.forEach((feature, i) => {
    const { poi, error } = readFeature(feature)
    if (poi) pois.push(poi)
    else errors.push(`Entrée ${i + 1} : ${error}`)
  })
  return { pois, errors }
}

export const NO_FILTER = { term: '', categories: [], region: '', province: '' }
export function filterFaPois(pois, { term, categories, region, province }) {
  const q = fold(term)
  return pois.filter(
    (p) =>
      (!q || fold(p.nom).includes(q) || fold(p.description).includes(q)) &&
      (!categories.length || categories.includes(p.categorie)) &&
      (!region || p.region === region) &&
      (!province || p.province === province),
  )
}
export const faRegions = (pois) => [...new Set(pois.map((p) => p.region).filter(Boolean))].sort(byName)
export const faProvinces = (pois, region) => [...new Set(pois.filter((p) => !region || p.region === region).map((p) => p.province).filter(Boolean))].sort(byName)
