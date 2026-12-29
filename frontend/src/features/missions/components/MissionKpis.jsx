import { useEffect, useRef, useState } from 'react'
import { Award, Zap, AlertCircle, ArrowLeftRight, TrendingUp } from 'lucide-react'

const reducedMotion = () =>
  document.documentElement.dataset.motion === 'reduced' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Valeur KPI animée (250 ms, sortie douce) vers sa nouvelle valeur ; immédiate si mouvement réduit.
function CountUp({ value }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const start = from.current
    if (start === value) return
    if (reducedMotion()) {
      from.current = value
      const id = requestAnimationFrame(() => setShown(value))
      return () => cancelAnimationFrame(id)
    }
    let frame
    const t0 = performance.now()
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / 250)
      const v = Math.round(start + (value - start) * (1 - (1 - p) ** 3))
      setShown(v)
      from.current = v
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <strong>{shown}</strong>
}

// Cartes KPI : libellé, pastille de contexte et valeur (groupes du cycle de vie).
export default function MissionKpis({ stats }) {
  const done = stats.total ? Math.round((stats.terminee / stats.total) * 100) : 0
  const items = [
    ['Total des missions', stats.total, 'green', Award, null],
    ['En préparation', stats.preparation, 'amber', Zap, 'À lancer'],
    ['À valider', stats.a_valider, 'red', AlertCircle, 'Urgent'],
    ['En cours / suspendues', stats.en_cours, 'blue', ArrowLeftRight, null],
    ['Terminées', stats.terminee, 'green', TrendingUp, `${done} %`],
  ]
  return (
    <div className="mk-grid">
      {items.map(([label, value, tone, Icon, chip]) => (
        <div key={label} className="mk-card">
          <div className="mk-top">
            <span>{label}</span>
            <em className={`mk-chip mk-${tone}${chip ? '' : ' mk-icon'}`} title={chip || label}>
              <Icon size={12} strokeWidth={2.4} />
              {chip}
            </em>
          </div>
          <CountUp value={value} />
        </div>
      ))}
    </div>
  )
}
