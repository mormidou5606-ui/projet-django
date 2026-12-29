import { useEffect, useState } from 'react'

// Charge `load(key)` à l'ouverture et à chaque changement de `key`.
// `load` doit être une fonction stable (définie hors du composant).
export function useResource(load, key) {
  const [state, setState] = useState({ data: null, error: '' })
  useEffect(() => {
    let active = true
    load(key).then(
      (data) => active && setState({ data, error: '' }),
      (e) => active && setState({ data: null, error: e.message }),
    )
    return () => {
      active = false
    }
  }, [load, key])
  return state
}
