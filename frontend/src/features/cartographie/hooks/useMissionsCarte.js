import { useEffect, useMemo, useState } from 'react'
import { listMissions, missionMarker } from '#features/missions/services/missionsService.js'
import { useDebouncedValue } from '#shared/hooks/useDebouncedValue.js'
import { ACTIVE, OUVERTES } from '../utils/calquesMissions.js'
import { normalize } from '../utils/recherche.js'

// Suivi opérationnel : missions non closes, filtrées par type, statut et recherche.
export function useMissionsCarte(communes) {
  const [missions, setMissions] = useState([])
  const [missionsError, setMissionsError] = useState('')
  const [term, setTerm] = useState('')
  const query = useDebouncedValue(term, 250)
  const [types, setTypes] = useState([])
  const [withSuspended, setWithSuspended] = useState(true)
  useEffect(() => {
    listMissions({ group: 'ouverte' }).then(setMissions, (e) => setMissionsError(e.message))
  }, [])
  // Missions non closes (suspendues si demandé), filtrées par type et recherche.
  const active = useMemo(
    () =>
      missions
        .filter((m) => OUVERTES.includes(m.status) && (withSuspended || m.status !== 'suspendue'))
        .filter((m) => !types.length || types.includes(m.type))
        .map((m) => ({ ...m, pos: missionMarker(m) || communes.get(m.province + normalize(m.commune)) || null })),
    [missions, types, withSuspended, communes],
  )
  const listed = useMemo(() => {
    const q = normalize(query)
    return q ? active.filter((m) => normalize([m.reference, m.title, m.unit, m.location].join(' ')).includes(q)) : active
  }, [active, query])
  // Les compteurs ne portent que sur les missions réellement engagées.
  const engagees = active.filter((m) => ACTIVE.includes(m.status))
  const stats = {
    missions: engagees.length,
    units: new Set(engagees.map((m) => m.unit)).size,
    staff: engagees.reduce((n, m) => n + m.assigned, 0),
  }
  const activeTypes = [...new Set(missions.filter((m) => OUVERTES.includes(m.status)).map((m) => m.type))]
  const toggleType = (t) => setTypes((list) => (list.includes(t) ? list.filter((x) => x !== t) : [...list, t]))
  const reset = () => {
    setTypes([])
    setWithSuspended(true)
  }
  const filtres = { types, toggleType, activeTypes, withSuspended, setWithSuspended, reset }
  return { active, listed, stats, error: missionsError, term, setTerm, filtres }
}
