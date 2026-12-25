import { contains } from './geo/math.js'
import areas from './assets/morocco_regions.json' with { type: 'json' }
export const links = {
  anef24: 'https://anef.ma/actualites/271',
  anef25: 'https://anef.ma/actualites/285',
  hcp: 'https://www.hcp.ma/file/238776/',
  dgm: 'https://www.marocmeteo.ma/sites/default/files/climat_report/pdfs/Maroc_Etat_Climat_2024.pdf',
  era: 'https://open-meteo.com/en/docs/historical-weather-api',
  geo: 'https://ancfcc.gov.ma/ProduitsCartographie/',
  copernicus: 'https://documentation.dataspace.copernicus.eu/',
}
export function morocco(point) {
  if (!Array.isArray(point)) return false
  const [lng, lat] = point
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 20 &&
    lat < 37 &&
    lng >= -18 &&
    lng < 0 &&
    areas.features.some((r) => contains(r.geometry, [lat, lng]))
  )
}
export function nationalQuakes(feed) {
  return {
    ...feed,
    features: feed.features.filter(
      (f) =>
        f.geometry?.type === 'Point' &&
        morocco(f.geometry.coordinates) &&
        f.properties?.type === 'earthquake' &&
        f.properties.mag >= 4.5,
    ),
  }
}
export const forests = [
  { year: 2024, total: 382, ha: 874, source: links.anef24, date: '15/05/2025' },
  {
    year: 2025,
    total: 418,
    ha: 1728,
    source: links.anef25,
    date: '28/04/2026',
  },
]
export const affected = [
  null,
  null,
  null,
  null,
  10,
  null,
  85,
  17,
  57,
  null,
  null,
  null,
]
export function climateStat(months, year, month) {
  const index = month ? [month] : Array.from({ length: 12 }, (_, i) => i + 1)
  let total = 0,
    days = 0,
    rain = 0
  for (const m of index) {
    const pair = months[year + '-' + String(m).padStart(2, '0')]
    if (!pair || !Number.isFinite(pair[0]) || !Number.isFinite(pair[1]))
      return null
    const duration = new Date(Date.UTC(year, m, 0)).getUTCDate()
    days += duration
    total += duration * pair[0]
    rain += pair[1]
  }
  return { temp: +(total / days).toFixed(1), rain: +rain.toFixed(1) }
}
export function facts(w) {
  return [
    [
      'ANEF · 15/05/2025',
      links.anef24,
      w(
        'Tanger-Tétouan-Al Hoceïma en 2024 · 123 feux et 346 ha parcourus. Fès-Meknès · 357 ha.',
        'طنجة تطوان الحسيمة في 2024 · 123 حريقاً و346 هكتاراً. فاس مكناس · 357 هكتاراً.',
        'Tanger-Tétouan-Al Hoceïma in 2024 · 123 fires and 346 ha affected. Fès-Meknès · 357 ha.',
      ),
    ],
    [
      'HCP · 08/09/2023',
      links.hcp,
      w(
        'Séisme d’Al Haouz · 169 communes sinistrées dans quatre régions étudiées.',
        'زلزال الحوز · 169 جماعة متضررة بأربع جهات شملتها الدراسة.',
        'Al Haouz earthquake · 169 affected municipalities in four regions studied.',
      ),
    ],
    [
      'DGM · 23–24/08/2024',
      links.dgm,
      w(
        'Crues soudaines à Ouarzazate et Tinghir après de fortes pluies.',
        'سيول مفاجئة في ورزازات وتنغير بعد تساقطات غزيرة.',
        'Heavy rainfall triggered flash floods in Ouarzazate and Tinghir.',
      ),
    ],
    [
      'DGM · 14/02/2024',
      links.dgm,
      w(
        'Vague de chaleur · 36,6 °C à Tan-Tan et 35,6 °C à Safi.',
        'موجة حر · 36.6° بطانطان و35.6° بآسفي.',
        'Heatwave · 36.6 °C in Tan-Tan and 35.6 °C in Safi.',
      ),
    ],
    [
      'DGM · 2023–2024',
      links.dgm,
      w(
        'Sécheresse · déficit pluviométrique de 46,64 % pendant la campagne agricole étudiée.',
        'جفاف · عجز في التساقطات بنسبة 46.64٪ خلال الموسم الفلاحي المدروس.',
        'Drought · rainfall deficit of 46.64% in the agricultural season studied.',
      ),
    ],
  ]
}

export const arRegions = [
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
export function review(rows) {
  const issues = { location: [], dates: [], area: [], duplicate: [] }
  const seen = new Set()
  for (const r of rows) {
    if (!morocco([r.longitude, r.latitude])) issues.location.push(r.id)
    if (
      r.start_date &&
      r.end_date &&
      Date.parse(r.end_date) < Date.parse(r.start_date)
    )
      issues.dates.push(r.id)
    if (r.area_ha != null && r.area_ha < 0) issues.area.push(r.id)
    if (r.name && r.start_date && r.latitude != null && r.longitude != null) {
      const key = JSON.stringify([
        r.name.trim().toLowerCase(),
        r.start_date,
        r.latitude,
        r.longitude,
      ])
      if (seen.has(key)) issues.duplicate.push(r.id)
      seen.add(key)
    }
  }
  return issues
}
