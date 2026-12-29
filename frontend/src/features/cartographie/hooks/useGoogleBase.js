import { useEffect, useRef, useState } from 'react'
import { credits, openSession, tileUrl } from '../services/googleTiles.js'

export const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY || ''

// Ajoute le fond Google à la carte quand il est choisi et tient sa mention légale à jour.
// `onError` est appelé une fois si Google refuse la clé, le quota ou la facturation.
export function useGoogleBase(map, active, onError) {
  const [credit, setCredit] = useState('')
  const [session, setSession] = useState('')
  const failed = useRef(onError)
  useEffect(() => {
    failed.current = onError
  })
  useEffect(() => {
    if (!map || !active || session) return
    const controller = new AbortController()
    openSession(GOOGLE_KEY, controller.signal)
      .then(({ session, tileSize }) => {
        if (controller.signal.aborted) return
        map.addSource('google', { type: 'raster', tiles: [tileUrl(GOOGLE_KEY, session)], tileSize, maxzoom: 22 })
        map.addLayer({ id: 'google', type: 'raster', source: 'google', paint: { 'raster-fade-duration': 200 } }, 'names')
        setSession(session)
      })
      .catch(() => controller.signal.aborted || failed.current())
    return () => controller.abort()
  }, [map, active, session])
  useEffect(() => {
    if (!map || !session) return
    map.setLayoutProperty('google', 'visibility', active ? 'visible' : 'none')
    if (!active) return
    let controller
    const update = () => {
      controller?.abort()
      controller = new AbortController()
      const { signal } = controller
      const b = map.getBounds()
      credits(
        GOOGLE_KEY,
        session,
        { zoom: map.getZoom(), north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() },
        signal,
      )
        .then((text) => signal.aborted || setCredit(text))
        .catch(() => {})
    }
    const refused = (e) => {
      if (e.sourceId === 'google' && [400, 401, 403, 429].includes(e.error?.status)) failed.current()
    }
    update()
    map.on('moveend', update)
    map.on('error', refused)
    return () => {
      controller?.abort()
      map.off('moveend', update)
      map.off('error', refused)
    }
  }, [map, active, session])
  return active && session ? credit : null
}
