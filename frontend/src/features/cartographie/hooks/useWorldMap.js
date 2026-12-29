import { useEffect, useRef, useState } from 'react'
import * as ml from '../services/maplibre.js'
import { available, drawLabels } from '../layers/labels.js'
import { addOperations } from '../layers/operations.js'
import { style } from '../layers/style.js'
import { BORNES, MAROC, ZOOM_MIN } from '../utils/cadre.js'
import { ZOOM_MAX, ZOOM_VISIBLE } from '../utils/echelle.js'
import { wrap } from '../utils/events.js'

// Crée la carte principale dans `host`, les noms des lieux sur le canevas `ink`.
// `state` garde les dernières propriétés du composant, lues au moment de chaque événement.
export function useWorldMap(props) {
  const host = useRef(null),
    ink = useRef(null),
    state = useRef(props)
  const [map, ready] = useState(null),
    [broken, fail] = useState(false),
    [missing, notify] = useState(''),
    [proche, approcher] = useState(false)
  useEffect(() => {
    state.current = props
  })
  useEffect(() => {
    let m,
      local = {},
      active = true,
      timeout
    try {
      m = new ml.Map({
        container: host.current,
        style: style(),
        // Le Maroc au milieu de la partie visible, hors des panneaux.
        bounds: MAROC,
        fitBoundsOptions: { padding: state.current.marges() },
        minZoom: ZOOM_MIN,
        maxBounds: BORNES,
        maxZoom: ZOOM_MAX,
        attributionControl: false,
        renderWorldCopies: false,
        dragRotate: false,
        touchPitch: false,
        maxPitch: 0,
        canvasContextAttributes: { preserveDrawingBuffer: false, antialias: true },
      })
      m.addControl(
        new ml.AttributionControl({
          compact: true,
          customAttribution: '© OpenStreetMap · GeoNames · Natural Earth',
        }),
        'bottom-right',
      )
      m.addControl(new ml.ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-left')
      m.addControl(new ml.ScaleControl({ maxWidth: 100, unit: 'imperial' }), 'bottom-left')
      m.on('error', (e) => {
        const name = e.sourceId || e.error?.message || ''
        if (
          /satellite|plan|topo|ArcGIS|tile.opentopo|dem|terrarium/i.test(name) &&
          active
        )
          notify(
            name.includes('dem') || name.includes('terrarium')
              ? 'DEM'
              : 'Tiles',
          )
      })
      m.on('style.load', () => {
        if (!active) return
        m.touchZoomRotate.disableRotation()
        addOperations(m)
        ready(m)
      })
      const draw = () => {
        // La page peut être quittée pendant un déplacement de la carte.
        if (!ink.current) return
        const s = state.current
        drawLabels(
          m,
          ink.current,
          s.places,
          s.layers.hydro,
          s.layers.admin,
          s.base === 'plan',
          local,
        )
      }
      m.on('move', draw)
      // De près, les éléments 3D d'une mission remplacent son épingle.
      m.on('zoom', () => approcher(m.getZoom() >= ZOOM_VISIBLE))
      m.on('moveend', () => {
        const c = m.getCenter()
        if (host.current) host.current.dataset.near = String(m.getZoom() >= 6.5)
        state.current.onView([
          c.lat,
          c.lng,
          m.getZoom(),
          m.getPitch(),
          m.getBearing(),
        ])
      })
      m.on('click', (e) => {
        // Outil actif (mesure, repère) : le clic lui est réservé.
        if (state.current.onPick?.({ lat: e.lngLat.lat, lng: wrap(e.lngLat.lng) })) return
        const hit = local.hits?.find(
          ({ x, y, size }) =>
            Math.abs(e.point.x - x) < size && Math.abs(e.point.y - y + 6) < 13,
        )
        const q =
          m.getLayer('quakes') &&
          m.queryRenderedFeatures(e.point, { layers: ['quakes'] })[0]
        if (q) {
          state.current.showQuake(q.properties)
          return
        }
        const projected = m.project(e.lngLat)
        if (Math.hypot(e.point.x - projected.x, e.point.y - projected.y) > 3)
          return
        if (hit) state.current.visit(hit.p)
        else if (available(m, e.lngLat))
          state.current.visit({
            name:
              e.lngLat.lat.toFixed(2) +
              '°, ' +
              wrap(e.lngLat.lng).toFixed(2) +
              '°',
            lat: +e.lngLat.lat.toFixed(3),
            lng: +wrap(e.lngLat.lng).toFixed(3),
            kind: 'point',
          })
      })
      const resize = new ResizeObserver(() => {
        m.resize()
        draw()
      })
      resize.observe(host.current)
      timeout = setTimeout(() => {
        if (!m.isStyleLoaded() && !m.getLayer('land')) fail(true)
      }, 18000)
      return () => {
        active = false
        clearTimeout(timeout)
        resize.disconnect()
        m.remove()
      }
    } catch {
      queueMicrotask(() => fail(true))
      m?.remove()
    }
  }, [])
  return { host, ink, map, broken, missing, notify, proche }
}
