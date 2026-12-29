import { useEffect, useState } from 'react'
import { allPages } from '#shared/api/client.js'
import { toError } from '#shared/api/errors.js'

// Unités enregistrées : seules leur identité et leur position servent à la carte.
export function useTeams() {
  const [teams, setTeams] = useState([])
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    allPages('/teams/', { signal: controller.signal })
      .then((r) => setTeams(r.data))
      .catch((e) => controller.signal.aborted || setError(toError(e).message))
    return () => controller.abort()
  }, [])
  return { teams, error }
}
