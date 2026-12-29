import { Check } from 'lucide-react'

// Indicateur d'étapes. Une étape déjà validée (ou la courante) est cliquable.
export default function Stepper({ steps, current, reached, invalid = [], onSelect }) {
  return (
    <ol className="missions-stepper" style={{ '--progress': `${steps.length > 1 ? (current / (steps.length - 1)) * 100 : 0}%` }}>
      {steps.map((label, i) => {
        const state = i === current ? 'current' : i < reached ? 'done' : 'todo'
        return (
          <li key={label} data-state={state} data-invalid={invalid.includes(i) || undefined}>
            <button
              type="button"
              disabled={i > reached}
              aria-current={i === current ? 'step' : undefined}
              onClick={() => onSelect(i)}
            >
              <b>{state === 'done' && !invalid.includes(i) ? <Check size={14} /> : i + 1}</b>
              <span>{label}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
