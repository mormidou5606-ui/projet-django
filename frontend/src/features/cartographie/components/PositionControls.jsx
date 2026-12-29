import { RotateCcw, RotateCw, Trash2, Undo2 } from 'lucide-react'
import { MAX_POIGNEES } from '../utils/zones.js'

// Consigne de l'outil choisi dans la palette.
export function AideOutil({ outil, loin, zone, nouvelle }) {
  return (
    <div className="el-aide" role="status">
      {outil.zone === 'polygone'
        ? nouvelle || zone.length < 3
          ? `${outil.aide} (${nouvelle ? 0 : zone.length}/3 au minimum).`
          : 'Ajoutez des points, ou cliquez sur le premier point pour fermer la zone.'
        : outil.zone
          ? outil.aide
          : loin && !outil.points
            ? 'Cliquez sur le lieu pour vous en approcher.'
            : <>Cliquez à l’endroit où poser : <bdi>{outil.nom}</bdi>.</>}
    </div>
  )
}

// Zone tracée : nombre de points et retrait.
export function ListeZone({ zone, onRetirerDernier, onRetirer }) {
  return (
    <ul className="el-liste" aria-label="Zone tracée">
      <li>
        Zone · {zone.length} point{zone.length > 1 && 's'}
        {zone.length <= MAX_POIGNEES && (
          <button type="button" aria-label="Retirer le dernier point de la zone" title="Retirer le dernier point" onClick={onRetirerDernier}>
            <Undo2 size={14} />
          </button>
        )}
        <button type="button" aria-label="Retirer la zone" title="Retirer la zone" onClick={onRetirer}>
          <Trash2 size={14} />
        </button>
      </li>
    </ul>
  )
}

// Commandes de l'élément 3D choisi.
export function BarreElement({ element: e, rang, onTourner, onRetirer, onRetirerForme }) {
  const nom = `${e.nom} ${rang}`
  return (
    <>
      <span>
        <bdi>{e.nom}</bdi> {rang}
      </span>
      <div>
        <button type="button" aria-label={`Tourner ${nom} à gauche`} title="Tourner à gauche" onClick={() => onTourner(315)}>
          <RotateCcw size={16} />
        </button>
        <button type="button" aria-label={`Tourner ${nom} à droite`} title="Tourner à droite" onClick={() => onTourner(45)}>
          <RotateCw size={16} />
        </button>
        {onRetirerForme && (
          <button type="button" aria-label="Retirer toute la forme" title="Retirer toute la forme" onClick={onRetirerForme}>
            <Undo2 size={16} />
          </button>
        )}
        <button type="button" aria-label={`Retirer ${nom}`} title="Retirer" onClick={onRetirer}>
          <Trash2 size={16} />
        </button>
      </div>
    </>
  )
}
