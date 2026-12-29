import { Building2, ChevronDown, Layers, Map as MapIcon, MapPin, MapPinned, Maximize, Minimize, Rotate3d, Ruler, SlidersHorizontal } from 'lucide-react'
import { MISSION_TYPES } from '#features/missions/services/referentials.js'
import { BASES } from '../data/calques.js'
import { usePopover } from '../hooks/usePopover.js'
import { distanceKm } from '../utils/geo.js'
import Finder from './Finder.jsx'

// Barre au-dessus de la carte : recherche d'un lieu, fond, outils et filtres des missions.
export default function MapToolbar({ places, visit, lang, onReset, panel, togglePanel, full, toggleFull, base, setBase, tool, pickTool, closeTool, measure, clearMeasure, show3d, setShow3d, filtres }) {
  const [menu, setMenu, menuBox] = usePopover()
  const km = distanceKm(measure)
  return (
    <div className="gm-head" ref={menuBox}>
      <div className="gm-top">
        <Finder places={places} visit={visit} lang={lang} />
        <button type="button" className="gm-home" title="Retour au Maroc" onClick={onReset}>
          <MapPinned size={16} /> Maroc
        </button>
        <button type="button" className="gm-ico" title="Calques" aria-label="Calques" aria-pressed={panel === 'layers'} onClick={() => togglePanel('layers')}>
          <Layers size={17} />
        </button>
        <button type="button" className="gm-ico" title="Plein écran" aria-label="Plein écran" onClick={() => toggleFull()}>
          {full ? <Minimize size={17} /> : <Maximize size={17} />}
        </button>
      </div>
      <div className="gm-tools">
        <div className="gm-drop">
          <button type="button" className="gm-chip" aria-expanded={menu === 'base'} onClick={() => setMenu(menu === 'base' ? '' : 'base')}>
            <MapIcon size={15} /> {BASES.find(([k]) => k === base)[1]} <ChevronDown size={14} />
          </button>
          {menu === 'base' && (
            <div className="gm-menu" role="menu">
              {BASES.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="menuitemradio"
                  aria-checked={base === k}
                  onClick={() => {
                    setBase(k)
                    setMenu('')
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <button type="button" className="gm-chip" aria-pressed={tool === 'measure'} onClick={() => pickTool('measure')}>
          <Ruler size={15} /> Mesurer
        </button>
        <button type="button" className="gm-chip" aria-pressed={tool === 'marker'} onClick={() => pickTool('marker')}>
          <MapPin size={15} /> Marqueur
        </button>
        <button type="button" className="gm-chip" aria-pressed={show3d} onClick={() => setShow3d(!show3d)}>
          <Rotate3d size={15} /> 3D
        </button>
        <button type="button" className="gm-chip" title="Sites des Forces Auxiliaires" aria-pressed={panel === 'fa'} onClick={() => togglePanel('fa')}>
          <Building2 size={15} /> Sites FA
        </button>
        <div className="gm-drop">
          <button type="button" className="gm-chip" aria-expanded={menu === 'filters'} aria-pressed={filtres.types.length > 0 || !filtres.withSuspended} onClick={() => setMenu(menu === 'filters' ? '' : 'filters')}>
            <SlidersHorizontal size={15} /> Filtres
          </button>
          {menu === 'filters' && (
            <div className="gm-menu gm-filters">
              <b>Types de mission</b>
              {filtres.activeTypes.map((t) => (
                <label key={t}>
                  <input type="checkbox" checked={filtres.types.includes(t)} onChange={() => filtres.toggleType(t)} />
                  {MISSION_TYPES.find((o) => o.value === t)?.label || t}
                </label>
              ))}
              <label className="gm-sep">
                <input type="checkbox" checked={filtres.withSuspended} onChange={() => filtres.setWithSuspended(!filtres.withSuspended)} />
                Inclure les missions suspendues
              </label>
              <button
                type="button"
                className="gm-link"
                disabled={!filtres.types.length && filtres.withSuspended}
                onClick={filtres.reset}
              >
                Réinitialiser
              </button>
            </div>
          )}
        </div>
      </div>
      {tool && (
        <div className="gm-hint" role="status">
          {tool === 'measure'
            ? measure.length < 2
              ? 'Cliquez sur la carte pour placer les points à mesurer.'
              : `Distance : ${km.toLocaleString('fr-FR', { maximumFractionDigits: km < 10 ? 2 : 1 })} km`
            : 'Cliquez sur la carte pour poser un repère (clic sur un repère pour le retirer).'}
          {tool === 'measure' && measure.length > 0 && (
            <button type="button" onClick={() => clearMeasure()}>
              Effacer
            </button>
          )}
          <button type="button" onClick={() => closeTool()}>
            Terminer
          </button>
        </div>
      )}
    </div>
  )
}
