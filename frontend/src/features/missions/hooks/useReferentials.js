import { useEffect, useState } from 'react'
import { loadReferentials } from '../services/missionsService.js'

// Listes du formulaire et droits de l'utilisateur, relus à chaque ouverture de page :
// une habilitation retirée ou un stock modifié est pris en compte sans se reconnecter.
export function useReferentials() {
  const [state, setState] = useState({ refs: null, error: '' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    loadReferentials().then(
      (refs) => active && setState({ refs, error: '' }),
      (e) => active && setState({ refs: null, error: e.message }),
    )
    return () => {
      active = false
    }
  }, [attempt])
  return { ...state, retry: () => setAttempt((n) => n + 1) }
}
