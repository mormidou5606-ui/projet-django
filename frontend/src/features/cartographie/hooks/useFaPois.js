import { useCallback, useEffect, useState } from 'react'
import api from '#shared/api/client.js'
import { toError } from '#shared/api/errors.js'
import { parseFaGeoJSON } from '../utils/faPoi.js'

// Sites enregistrés en base. `error` signale une base injoignable.
export function useFaPois() {
  const [pois, setPois] = useState([])
  const [error, setError] = useState('')
  const [archives, setArchives] = useState(false)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    api
      .get('/maps/pois/geojson/', { signal, params: archives ? { archives: 1 } : undefined })
      .then((r) => {
        setPois(parseFaGeoJSON(r.data).pois)
        setError('')
      })
      .catch((e) => {
        if (signal.aborted) return
        setError(toError(e).message)
        setPois([])
      })
    return () => controller.abort()
  }, [archives, version])
  const reload = useCallback(() => setVersion((n) => n + 1), [])
  return { pois, error, archives, setArchives, reload }
}
