import { useEffect, useRef, useState } from 'react'

// Éléments 3D : Three.js et les modèles ne sont chargés que si l'on s'approche d'une mission qui en a.
export function useElements3d(map, elements, proche, notify) {
  const layer3d = useRef(null)
  const wanted = proche && Boolean(elements?.length)
  const [ready3d, setReady3d] = useState(false)
  useEffect(() => {
    if (!map || !wanted || layer3d.current) return
    let active = true
    import('../layers/elements3d.js')
      .then(({ createElementsLayer }) => {
        if (!active || layer3d.current) return
        layer3d.current = createElementsLayer()
        map.addLayer(layer3d.current)
        setReady3d(true)
      })
      .catch(() => active && notify('3D'))
    return () => {
      active = false
    }
  }, [map, wanted, notify])
  useEffect(() => {
    if (ready3d) layer3d.current.setElements(elements || [])
  }, [ready3d, elements])
}
