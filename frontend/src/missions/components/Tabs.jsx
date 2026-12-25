import { useEffect, useRef } from 'react'

// Onglets accessibles (role="tablist"), flèches gauche/droite, Début/Fin.
export default function Tabs({ tabs, current, onChange, id = 'tabs' }) {
  const refs = useRef([])
  // Sur mobile la barre défile : garde l'onglet actif visible.
  useEffect(() => {
    refs.current[tabs.findIndex((t) => t.key === current)]?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [current]) // eslint-disable-line react-hooks/exhaustive-deps
  const move = (e, i) => {
    const rtl = document.documentElement.dir === 'rtl'
    const keys = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }
    let next = null
    if (e.key in keys) next = (i + keys[e.key] + tabs.length) % tabs.length
    if (e.key === 'Home') next = 0
    if (e.key === 'End') next = tabs.length - 1
    if (next === null) return
    e.preventDefault()
    onChange(tabs[next].key)
    refs.current[next]?.focus()
  }
  return (
    <div className="missions-tabs" role="tablist">
      {tabs.map(({ key, label, count }, i) => (
        <button
          key={key}
          ref={(el) => (refs.current[i] = el)}
          type="button"
          role="tab"
          id={`${id}-${key}`}
          aria-selected={current === key}
          aria-controls={`${id}-panel`}
          tabIndex={current === key ? 0 : -1}
          onClick={() => onChange(key)}
          onKeyDown={(e) => move(e, i)}
        >
          {label}
          {count != null && <small>{count}</small>}
        </button>
      ))}
    </div>
  )
}
