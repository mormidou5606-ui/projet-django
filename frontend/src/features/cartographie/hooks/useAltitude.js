import { useEffect, useState } from 'react'
import atlas from '../data/atlas.bin?url'
import { elevation, pixel } from '../utils/geo.js'

// Altitude au centre de la carte, lue dans la grille embarquée.
export function useAltitude(map) {
  const [height, altitude] = useState(null)
  useEffect(() => {
    if (!map) return
    const controller = new AbortController()
    let grid
    const showHeight = () => {
      const { lat, lng } = map.getCenter()
      altitude(elevation(grid, [lat, lng]))
    }
    const inAtlas = ({ lat, lng }) =>
      pixel([lat, lng]).every((x) => x >= 0 && x < 1792)
    function load() {
      if (grid || !inAtlas(map.getCenter())) return
      grid = []
      fetch(atlas, { signal: controller.signal })
        .then((r) => r.arrayBuffer())
        .then((b) => {
          if (!controller.signal.aborted && b.byteLength === 1792 * 1792 * 2) {
            grid = new Int16Array(b)
            showHeight()
          }
        })
        .catch(() => {})
    }
    load()
    map.on('moveend', load)
    map.on('move', showHeight)
    return () => {
      controller.abort()
      map.off('moveend', load)
      map.off('move', showHeight)
    }
  }, [map])
  return height
}
