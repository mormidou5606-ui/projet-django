import { useEffect, useState } from 'react'

// Valeur retardée : la recherche ne filtre qu'après une pause de frappe.
export function useDebouncedValue(value, delay = 250) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])
  return debounced
}
