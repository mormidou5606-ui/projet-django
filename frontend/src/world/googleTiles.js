// Fond satellite de Google (Map Tiles API). Les données de l'application ne lui sont pas envoyées :
// Google ne reçoit que la zone affichée.
const API = 'https://tile.googleapis.com'

async function read(response) {
  // Le corps de l'erreur n'est pas repris : l'adresse appelée contient la clé.
  if (!response.ok) throw new Error(`Google Maps ${response.status}`)
  return response.json()
}

// Une session décrit le type de carte. Google la garde valide environ deux semaines.
export async function openSession(key, signal) {
  const { session, tileWidth } = await read(
    await fetch(`${API}/v1/createSession?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mapType: 'satellite', language: 'fr', region: 'MA' }),
      signal,
    }),
  )
  return { session, tileSize: tileWidth || 256 }
}

const query = (key, session) => `session=${encodeURIComponent(session)}&key=${encodeURIComponent(key)}`

export const tileUrl = (key, session) => `${API}/v1/2dtiles/{z}/{x}/{y}?${query(key, session)}`

// Mention légale de la zone affichée. Son affichage est obligatoire.
export async function credits(key, session, { zoom, north, south, east, west }, signal) {
  const clamp = (n, max) => Math.max(-max, Math.min(max, n))
  const area = new URLSearchParams({
    zoom: Math.max(0, Math.min(22, Math.round(zoom))),
    north: clamp(north, 89.9),
    south: clamp(south, 89.9),
    east: clamp(east, 180),
    west: clamp(west, 180),
  })
  return (await read(await fetch(`${API}/tile/v1/viewport?${query(key, session)}&${area}`, { signal }))).copyright || ''
}
