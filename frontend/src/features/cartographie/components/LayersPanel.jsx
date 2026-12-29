import { BASES, LAYER_TEXT } from '../data/calques.js'

// Choix du fond de carte et des calques d'analyse.
export default function LayersPanel({ base, setBase, layers, onToggle }) {
  return (
    <>
      <div className="eg-switch">
        {BASES.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={base === k} onClick={() => setBase(k)}>
            {label}
          </button>
        ))}
      </div>
      {Object.keys(LAYER_TEXT).map((k) => (
        <label key={k}>
          {LAYER_TEXT[k]}
          <input type="checkbox" checked={layers[k]} onChange={() => onToggle(k)} />
        </label>
      ))}
    </>
  )
}
