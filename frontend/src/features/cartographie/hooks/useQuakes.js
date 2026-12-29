import { useEffect, useState } from 'react'
import quakesUrl from '../data/quakes.json?url'
import { nationalQuakes } from '../utils/national.js'

// USGS earthquakes (M4.5+, 7 days); falls back to the bundled copy offline
export function useQuakes() {
  const [quake, load] = useState(null)
  useEffect(() => {
    const controller = new AbortController(),
      signal = controller.signal
    const set = (value) => {
      if (!signal.aborted) load(value)
    }
    function events() {
      if (document.hidden) return
      fetch(
        'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson',
        {
          signal: AbortSignal.any([signal, AbortSignal.timeout(16000)]),
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        },
      )
        .then((r) => r.json())
        .then((d) => {
          if (!d.features || !d.metadata) throw Error()
          set(nationalQuakes(d))
        })
        .catch(() => {
          if (!signal.aborted)
            fetch(quakesUrl, { signal })
              .then((r) => r.json())
              .then((d) =>
                set((v) => ({ ...(v || nationalQuakes(d)), archive: true })),
              )
              .catch(() => {})
        })
    }
    events()
    const id = setInterval(events, 900000)
    return () => {
      controller.abort()
      clearInterval(id)
    }
  }, [])
  return quake
}
