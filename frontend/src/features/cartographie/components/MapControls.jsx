import { Compass, Layers, LocateFixed, Maximize, Minimize, Minus, Plus, Ruler } from 'lucide-react'

// Boutons au bord de la carte : zoom, 3D, recentrage, plein écran et boussole.
export default function MapControls({ zoomBy, show3d, setShow3d, onFit, panel, togglePanel, tool, pickTool, full, toggleFull, onNorth, bearing }) {
  return (
    <>
      <div className="gm-ctrl">
        <div>
          <button type="button" title="Zoom avant" aria-label="Zoom avant" onClick={() => zoomBy(1)}>
            <Plus size={18} />
          </button>
          <button type="button" title="Zoom arrière" aria-label="Zoom arrière" onClick={() => zoomBy(-1)}>
            <Minus size={18} />
          </button>
          <button type="button" className="gm-txt" title="Vue 3D" aria-pressed={show3d} onClick={() => setShow3d(!show3d)}>
            3D
          </button>
          <button type="button" title="Recentrer sur les missions" aria-label="Recentrer sur les missions" onClick={onFit}>
            <LocateFixed size={18} />
          </button>
        </div>
        <div>
          <button type="button" title="Calques" aria-label="Calques" aria-pressed={panel === 'layers'} onClick={() => togglePanel('layers')}>
            <Layers size={18} />
          </button>
          <button type="button" title="Mesurer" aria-label="Mesurer" aria-pressed={tool === 'measure'} onClick={() => pickTool('measure')}>
            <Ruler size={18} />
          </button>
          <button type="button" title="Plein écran" aria-label="Plein écran" onClick={() => toggleFull()}>
            {full ? <Minimize size={18} /> : <Maximize size={18} />}
          </button>
        </div>
      </div>

      <div className="gm-compass">
        <button type="button" title="Nord en haut" aria-label="Nord en haut" onClick={onNorth}>
          N
        </button>
        <button type="button" title="Vue à plat" aria-label="Vue à plat" onClick={() => (show3d ? setShow3d(false) : onNorth())}>
          <Compass size={18} style={{ transform: `rotate(${-(bearing || 0)}deg)` }} />
        </button>
      </div>
    </>
  )
}
