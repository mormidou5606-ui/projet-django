// Ce que la carte montre des missions : repères et zones, dans la couleur de leur statut.
import { MISSION_TYPES, STATUS_COLORS } from '#features/missions/services/referentials.js'
import { POINTS_OF_INTEREST } from '../data/publicPlaces.js'
import { faCategory } from './faPoi.js'
import { circle } from './geo.js'
import { statutUnite } from './unites.js'

// Rayon indicatif (km) des zones de surveillance selon le type de mission.
const ZONE_RADIUS = { surveillance_frontaliere: 22, protection_site: 6, patrouille_rurale: 14 }
// Rayon (km) des autres missions, si aucune zone n'a été tracée.
const ZONE_DEFAUT = 0.8
export const ACTIVE = ['en_cours', 'suspendue']
// Une mission est sur la carte dès son enregistrement, jusqu'à sa clôture ou son annulation.
export const OUVERTES = ['planifiee', 'en_attente_validation', 'validee', ...ACTIVE]

// Zone tracée dans le formulaire de la mission, sinon un cercle indicatif.
const surface = (m, km) => (m.zone.length ? { type: 'Polygon', coordinates: [[...m.zone, m.zone[0]]] } : circle(m.pos, km))
const typeShort = (v) => MISSION_TYPES.find((o) => o.value === v)?.short || v

// Repères HTML : unités, missions, points d'intérêt, sites FA et repères personnels.
export function reperes({ visible, listed, unites, unite, focus, marks, faShown, faArchives }) {
  const list = []
  if (visible.missions) {
    unites.forEach((u) => list.push({ id: 'u' + u.id, kind: 'unite', lat: u.lat, lng: u.lng, label: u.name, title: `Unité responsable · ${u.name}`, color: STATUS_COLORS[statutUnite(u, focus)], active: u === unite, unite: u }))
    listed.forEach(
      (m) =>
        m.pos &&
        list.push({ id: 'm' + m.id, kind: 'mission', modele: visible.elements && m.elements.length > 0, lat: m.pos.lat, lng: m.pos.lng, label: `${m.reference} • ${typeShort(m.type)}`, title: m.title + (m.pos.approximate ? ' (position approximative : commune)' : ''), color: STATUS_COLORS[m.status], active: focus === m.id, mission: m }),
    )
  }
  if (visible.poi) POINTS_OF_INTEREST.forEach((p, i) => list.push({ id: 'p' + i, kind: 'poi', lat: p.lat, lng: p.lng, label: p.name, title: `${p.kind} · ${p.name}` }))
  // Un site archivé n'apparaît que dans la liste du panneau.
  if (visible.fa && !faArchives)
    faShown.forEach((p) => p.lat !== null && list.push({ id: 'fa' + p.id, kind: 'fa-' + p.categorie, lat: p.lat, lng: p.lng, label: p.nom, title: `${faCategory(p.categorie).label} · ${p.nom}`, color: faCategory(p.categorie).color, fa: p.id }))
  marks.forEach((k, i) => list.push({ ...k, kind: 'custom', label: `Repère ${i + 1}`, title: 'Repère — cliquer pour le retirer' }))
  // Une unité est mise en avant : seuls son repère et celui de sa mission gardent leur intensité.
  return unite ? list.map((k) => ({ ...k, dim: !k.active })) : list
}

// Zones de toutes les missions affichées ; la mission choisie ressort.
export function zonesMissions(listed, chosen) {
  // Une position approximative (centre de la commune) ne désigne aucune zone précise.
  const situees = listed.filter((m) => m.zone.length || (m.pos && !m.pos.approximate))
  return {
    type: 'FeatureCollection',
    features: situees.map((m) => ({
      type: 'Feature',
      properties: { couleur: STATUS_COLORS[m.status], opacite: !chosen ? 0.38 : m === chosen ? 0.45 : 0.1, trait: m === chosen ? 2.5 : 1.6 },
      geometry: surface(m, (ACTIVE.includes(m.status) && ZONE_RADIUS[m.type]) || ZONE_DEFAUT),
    })),
  }
}
