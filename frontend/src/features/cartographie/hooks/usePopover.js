import { useEffect, useRef, useState } from 'react'

// Petite fenêtre déroulante fermée au clic extérieur / Échap.
export function usePopover() {
  const [open, setOpen] = useState('')
  const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => !box.current?.contains(e.target) && setOpen('')
    const esc = (e) => e.key === 'Escape' && setOpen('')
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  return [open, setOpen, box]
}
