import { useEffect, useMemo, useState } from 'react'
import placesUrl from '../data/places.json?url'
import names from '../data/region_labels.json'
import { moroccanPlaces } from '#shared/data/places.js'
import { morocco } from '../utils/national.js'
import { normalize } from '../utils/recherche.js'

const arabicRegions = [
  'طنجة تطوان الحسيمة',
  'الشرق',
  'فاس مكناس',
  'الرباط سلا القنيطرة',
  'بني ملال خنيفرة',
  'الدار البيضاء سطات',
  'مراكش آسفي',
  'درعة تافيلالت',
  'سوس ماسة',
  'كلميم واد نون',
  'العيون الساقية الحمراء',
  'الداخلة وادي الذهب',
]
// Lieux du Maroc seulement : aucun nom hors des 12 régions.
const surLaCarte = ([lng, lat, kind, , , en]) => {
  if (['commune', 'province'].includes(kind)) return true
  if (kind !== 'country') return morocco([lng, lat])
  return en === 'Morocco'
}

// Lieux nommés sur la carte, et centre de chaque commune par code de province et nom.
export function usePlaces(lang) {
  const [raw, cache] = useState([])
  useEffect(() => {
    fetch(placesUrl)
      .then((r) => r.json())
      .then(cache)
      .catch(() => {})
  }, [])
  const places = useMemo(() => {
    const rows = raw.filter(surLaCarte).map(([lng, lat, kind, fr, ar, en, detail, rank]) => ({
      lat,
      lng,
      kind,
      name: { fr, ar, en }[lang] || fr || en,
      detail,
      rank,
      query: normalize([fr, ar, en].join(' ')),
    }))
    return [
      ...names.map((p, i) => ({
        ...p,
        kind: 'region',
        name: lang === 'ar' ? arabicRegions[i] : p.name,
        rank: 6,
        query: normalize(p.name + ' ' + arabicRegions[i]),
      })),
      ...moroccanPlaces.map((p) => ({
        ...p,
        kind: 'city',
        rank: 5,
        query: normalize(p.name),
      })),
      ...rows,
    ]
      .filter((p) => p.name)
      .sort((a, b) => a.rank - b.rank)
  }, [raw, lang])
  // Mission sans coordonnées : repère au centre de sa commune, signalé comme approximatif.
  const communes = useMemo(() => {
    const index = new Map()
    for (const [lng, lat, kind, fr, , , code] of raw) if (kind === 'commune') index.set(code.slice(0, 6) + normalize(fr), { lat, lng, approximate: true })
    return index
  }, [raw])
  return { places, communes }
}
