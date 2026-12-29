import { contains } from './geo.js'
import areas from '../data/morocco_regions.json' with { type: 'json' }

// Vrai si [lng, lat] tombe dans une des 12 régions.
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
