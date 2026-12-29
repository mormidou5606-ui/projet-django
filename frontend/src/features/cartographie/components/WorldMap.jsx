import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useWorldMap } from '../hooks/useWorldMap.js'
import { useAltitude } from '../hooks/useAltitude.js'
import { useGoogleBase } from '../hooks/useGoogleBase.js'
import { useMapLayers } from '../hooks/useMapLayers.js'
import { useFly, useTilt } from '../hooks/useMapCamera.js'
import { useMarkers, usePin, usePopup } from '../hooks/useMapMarkers.js'
import { useElements3d } from '../hooks/useElements3d.js'
import { useOperations } from '../hooks/useOperations.js'
import { useWords } from '#shared/i18n/useWords.js'

// Carte principale : chaque hook tient une responsabilité, dans l'ordre où la carte les applique.
export default function WorldMap(props) {
  const w = useWords()
  const [bubble] = useState(() => document.createElement('div'))
  const { base, fly, marges, pin, markers, onMarker, tilt, popup, onPopupClose, elements } = props
  const { host, ink, map, broken, missing, notify, proche } = useWorldMap(props)
  const height = useAltitude(map)
  const googleCredit = useGoogleBase(map, base === 'google', () => {
    notify('Google Maps')
    props.onBaseError()
  })
  useMapLayers(map, props)
  useFly(map, fly, marges)
  usePin(map, pin)
  useMarkers(map, markers, onMarker)
  useElements3d(map, elements, proche, notify)
  usePopup(map, popup, bubble, onPopupClose)
  useOperations(map, props)
  useTilt(map, tilt, fly)
  return (
    <>
      <div
        ref={host}
        className={'earth-host' + (proche ? ' est-proche' : '')}
      />
      <canvas ref={ink} />
      {popup && createPortal(popup.content, bubble)}
      {googleCredit !== null && (
        <div className="gm-google">
          <b translate="no">Google Maps</b> {googleCredit}
        </div>
      )}
      {Number.isFinite(height) && (
        <div className="eg-alt">
          ＋<span>≈ {height} m</span>
        </div>
      )}
      {broken && (
        <div className="earth-issue">
          WebGL 2 ·{' '}
          {w('Carte indisponible', 'الخريطة غير متاحة', 'Map unavailable')}
        </div>
      )}
      {missing && (
        <button className="earth-issue" onClick={() => notify('')}>
          {missing} ·{' '}
          {missing === 'Google Maps'
            ? w('Fond indisponible, Esri affiché', 'الخلفية غير متاحة، تم عرض Esri', 'Unavailable, showing Esri')
            : w('Couverture incomplète', 'تغطية ناقصة', 'Partial coverage')}{' '}
          ×
        </button>
      )}
    </>
  )
}
