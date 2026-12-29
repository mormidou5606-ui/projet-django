import { useEffect, useRef } from 'react'
import { MAROC } from '../utils/cadre.js'

// Déplacements demandés par la page.
export function useFly(map, fly, marges) {
  useEffect(() => {
    if (!map || !fly) return
    map.flyTo({
      ...(fly.maroc ? map.cameraForBounds(MAROC, { padding: marges() }) : fly),
      duration:
        document.documentElement.dataset.motion === 'reduced' ||
        matchMedia('(prefers-reduced-motion:reduce)').matches
          ? 0
          : (fly.duration ?? 1500),
    })
    if (!fly.pitch) return
    // Le relief chargé pendant l'approche peut relever la caméra, qui s'arrête alors trop loin
    // pour montrer les éléments 3D : une fois au-dessus du lieu, l'approche est terminée.
    const terminer = () => {
      const { lng, lat } = map.getCenter()
      const surPlace = Math.abs(lng - fly.center[0]) + Math.abs(lat - fly.center[1]) < 1e-5 // non interrompue
      if (surPlace && map.getZoom() < fly.zoom - 0.1) map.easeTo({ ...fly, duration: 600 })
    }
    map.once('moveend', terminer)
    return () => map.off('moveend', terminer)
  }, [map, fly, marges])
}

// Vue 3D : inclinaison + relief (MNT), retour à plat sinon.
export function useTilt(map, tilt, fly) {
  const latest = useRef({ tilt, fly })
  useEffect(() => {
    latest.current = { tilt, fly }
  })
  useEffect(() => {
    if (!map) return
    if (tilt) {
      map.setMaxPitch(80)
      map.dragRotate.enable()
      try {
        map.setTerrain({ source: 'dem', exaggeration: 1.4 })
      } catch {
        /* relief indisponible : inclinaison seule */
      }
      // Un déplacement vers une mission incline déjà la carte.
      if (!(latest.current.fly?.pitch && map.isMoving())) map.easeTo({ pitch: 58, duration: 900 })
      return
    }
    try {
      map.setTerrain(null)
    } catch {
      /* déjà à plat */
    }
    if (map.getPitch() === 0) {
      map.setMaxPitch(0)
      map.dragRotate.disable()
      return
    }
    map.once('moveend', () => {
      if (latest.current.tilt) return
      map.setMaxPitch(0)
      map.dragRotate.disable()
    })
    map.easeTo({ pitch: 0, bearing: 0, duration: 600 })
  }, [map, tilt])
}
