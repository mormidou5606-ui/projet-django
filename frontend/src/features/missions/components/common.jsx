import { AlertTriangle } from 'lucide-react'
import { btnGhost } from '#shared/components/ui.jsx'

// Composants d'état partagés : vide, erreur, liste de faits.
export function Empty({ children }) {
  return <p className="missions-empty-state">{children}</p>
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="missions-error-state" role="alert">
      <AlertTriangle size={18} />
      <span>{message || 'Une erreur est survenue lors du chargement.'}</span>
      {onRetry && (
        <button type="button" style={btnGhost} onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  )
}

export function Facts({ items }) {
  return (
    <dl className="missions-detail">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

// Squelettes de chargement (pulsation douce, désactivée si mouvement réduit).
const Bone = ({ w = '100%', h = 14, r = 6 }) => <span className="sk" style={{ width: w, height: h, borderRadius: r }} />

export function ListSkeleton({ rows = 8 }) {
  return (
    <div className="sk-wrap" role="status" aria-label="Chargement des missions">
      <div className="mk-grid">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="mk-card">
            <Bone w="60%" />
            <Bone w="30%" h={22} />
          </div>
        ))}
      </div>
      <div className="sk-tabs">
        {[90, 120, 80, 80, 90].map((w, i) => (
          <Bone key={i} w={w} h={16} />
        ))}
      </div>
      <div className="mt-card sk-table">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="sk-row">
            <Bone w={90} />
            <Bone w="26%" />
            <Bone w={90} />
            <Bone w="20%" />
            <Bone w={36} />
            <Bone w={80} />
            <Bone w={76} h={22} r={999} />
          </div>
        ))}
      </div>
    </div>
  )
}

export function DetailSkeleton() {
  return (
    <div className="sk-wrap" role="status" aria-label="Chargement de la mission">
      <div className="sk-head">
        <Bone w={44} h={44} r={10} />
        <div>
          <Bone w={360} h={22} />
          <Bone w={160} />
        </div>
      </div>
      <div className="mt-card sk-block">
        <Bone w="70%" h={18} />
        <Bone w="40%" />
      </div>
      <div className="sk-tabs">
        {[150, 90, 90, 90, 110, 90].map((w, i) => (
          <Bone key={i} w={w} h={16} />
        ))}
      </div>
      <div className="mt-card sk-grid">
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i}>
            <Bone w="45%" h={10} />
            <Bone w="80%" />
          </div>
        ))}
      </div>
    </div>
  )
}
