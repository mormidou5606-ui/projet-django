import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Download, Loader2 } from 'lucide-react'

const FORMATS = [
  ['xlsx', 'Excel (.xlsx)'],
  ['csv', 'CSV (.csv)'],
]

// Bouton d'export avec choix du format. onExport(format) renvoie une Promise.
export default function ExportMenu({ disabled, onExport }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => !box.current?.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  const run = async (format) => {
    setOpen(false)
    setBusy(true)
    await onExport(format)
    setBusy(false)
  }
  return (
    <div className="mt-menu" ref={box}>
      <button type="button" className="mh-btn" aria-expanded={open} aria-busy={busy || undefined} disabled={disabled || busy} onClick={() => setOpen(!open)}>
        {busy ? <Loader2 size={16} className="mi-spin" /> : <Download size={16} />} Export <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu">
          {FORMATS.map(([format, label]) => (
            <button key={format} type="button" role="menuitem" onClick={() => run(format)}>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
