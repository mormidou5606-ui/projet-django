import { GOOGLE_KEY } from '../hooks/useGoogleBase.js'

// Calques de fond et d'analyse conservés (panneau « Calques »).
export const LAYER_TEXT = {
  regions: '12 régions',
  admin: 'Provinces et communes',
  hydro: 'Fleuves, vallées et barrages',
  terrain: 'Relief ombré',
  lines: 'Courbes · 250 m',
  quakes: 'Séismes · 7 jours',
}
export const BASES = [
  ['plan', 'Plan'],
  ['satellite', 'Satellite'],
  ...(GOOGLE_KEY ? [['google', 'Google']] : []),
  ['topo', 'Relief'],
]

// Calques affichés à l'ouverture.
export const CALQUES = {
  regions: true,
  admin: false,
  hydro: false,
  terrain: false,
  lines: false,
  quakes: false,
}
