import { useRef, useEffect, useState } from 'react'
import landUrl from './data/land.geojson?url'
import riversUrl from './data/rivers.geojson?url'
import communesUrl from './data/communes.geojson?url'
import * as ml from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import regions from '../assets/morocco_regions.json'
import provinces from '../geo/data/provinces.json'
import contours from './data/contours.geojson?url'
import atlas from '../geo/data/atlas.bin?url'
import { elevation, pixel } from '../geo/math'
import { wrap } from './model'
import { useWords } from '../insights'
import workerURL from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
ml.setWorkerUrl(workerURL)
const tile = (tiles, maxzoom, attribution) => ({
  type: 'raster',
  tiles: [tiles],
  tileSize: 256,
  maxzoom,
  attribution,
})
const source = (data) => ({ type: 'geojson', data })
const raster = (id, src) => ({
  id,
  type: 'raster',
  source: src || id,
  paint: { 'raster-fade-duration': 200 },
})
function style() {
  const layer = (id, type, paint, minzoom = 0, src = id) => ({
    id,
    type,
    source: src,
    minzoom,
    paint,
  })
  return {
    version: 8,
    projection: { type: 'globe' },
    sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 7, 0] },
    sources: {
      land: source(landUrl),
      satellite: tile(
        'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        18,
        'Esri · Maxar · Earthstar Geographics',
      ),
      // Esri reference overlays: roads and place names over the satellite view
      roads: tile(
        'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        18,
        'Esri',
      ),
      names: tile(
        'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        18,
        'Esri',
      ),
      topo: tile(
        'https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
        15,
        '© OpenTopoMap · OSM · SRTM',
      ),
      regions: source(regions),
      provinces: source(provinces),
      rivers: source(riversUrl),
      dem: {
        type: 'raster-dem',
        tiles: [
          'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
        ],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 12,
        attribution: 'Mapzen · AWS',
      },
      quakes: source({ type: 'FeatureCollection', features: [] }),
    },
    layers: [
      {
        id: 'sea',
        type: 'background',
        paint: { 'background-color': '#103956' },
      },
      layer('land', 'fill', { 'fill-color': '#39695f' }),
      raster('satellite'),
      { ...raster('roads'), minzoom: 6 },
      // Place names from zoom 8; below that the app draws its own labels
      { ...raster('names'), minzoom: 8 },
      { ...raster('topo'), layout: { visibility: 'none' } },
      {
        id: 'shade',
        type: 'hillshade',
        source: 'dem',
        layout: { visibility: 'none' },
        paint: {
          'hillshade-exaggeration': 0.48,
          'hillshade-shadow-color': '#142f43',
          'hillshade-highlight-color': '#fff4d3',
        },
      },
      {
        ...layer(
          'border',
          'line',
          { 'line-width': 0.8, 'line-color': '#e0f1ff', 'line-opacity': 0.36 },
          0,
          'land',
        ),
        maxzoom: 4,
      },
      layer(
        'regions',
        'line',
        { 'line-width': 1.25, 'line-color': '#73f8c6' },
        2,
      ),
      layer(
        'provinces',
        'line',
        {
          'line-width': 0.85,
          'line-color': '#ffedbf',
          'line-dasharray': [4, 2],
        },
        5,
      ),
      layer('rivers', 'line', { 'line-width': 2, 'line-color': '#59caff' }, 5),

      layer('quakes', 'circle', {
        'circle-color': '#f68c43',
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['get', 'mag'],
          4,
          3,
          8,
          12,
        ],
        'circle-stroke-width': 1,
        'circle-stroke-color': '#ffe6bc',
        'circle-opacity': 0.8,
      }),
    ],
  }
}
function available(map, p) {
  return p && Math.abs(p.lat) <= 85.05113 && Math.abs(p.lng) <= 180
}
function drawLabels(map, canvas, places, hydro, admin, local) {
  const ctx = canvas.getContext('2d'),
    { clientWidth: w, clientHeight: h } = canvas
  const d = Math.min(2, devicePixelRatio)
  if (
    canvas.width !== Math.round(w * d) ||
    canvas.height !== Math.round(h * d)
  ) {
    canvas.width = w * d
    canvas.height = h * d
  }
  ctx.setTransform(d, 0, 0, d, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const z = map.getZoom(),
    bounds = map.getBounds(),
    blocks = [],
    hits = []
  ctx.textAlign = 'center'
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(2,9,22,.78)'
  ctx.lineJoin = 'round'
  if (z < 0.15) {
    local.hits = []
    return
  }
  for (const p of places) {
    if (
      p.rank > z + 1.2 ||
      (z < 2.1 && p.kind !== 'country') ||
      !bounds.contains([p.lng, p.lat]) ||
      (p.kind === 'country' && z > 4) ||
      (['commune', 'province'].includes(p.kind) && !admin) ||
      (!hydro && ['river', 'valley', 'dam'].includes(p.kind))
    )
      continue
    if (!available(map, p)) continue
    const { x, y } = map.project([p.lng, p.lat])
    if (x < 5 || x > w - 5 || y < 12 || y > h - 5) continue
    // On the globe, skip places on the far side (screen point maps elsewhere)
    const back = map.unproject([x, y])
    if (Math.abs(back.lat - p.lat) > 0.5 || Math.abs(wrap(back.lng - p.lng)) > 0.5)
      continue
    const wide = p.kind === 'country',
      water = ['river', 'dam', 'valley'].includes(p.kind)

    ctx.font = (wide ? '650 11px' : '600 12px') + ' Inter, sans-serif'
    const size = ctx.measureText(p.name).width / 2 + 10
    if (
      blocks.some(
        ([a, b, c]) => Math.abs(a - x) < size + c && Math.abs(b - y) < 24,
      )
    )
      continue
    blocks.push([x, y, size])
    hits.push({ x, y, size, p })
    ctx.fillStyle = water
      ? '#80e6ff'
      : wide
        ? '#eff8f2'
        : p.kind === 'mountain'
          ? '#ffd580'
          : 'white'
    ctx.strokeText(p.name, x, y - 6)
    ctx.fillText(p.name, x, y - 6)
    if (!wide) {
      ctx.beginPath()
      ctx.arc(x, y + 1, 2.7, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fill()
    }
  }
  local.hits = hits
}
// Icônes des repères (SVG en ligne, couleur héritée).
const MARK_ICON = {
  mission: '<path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z"/>',
  unit: '<path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z"/>',
  poi: '<circle cx="12" cy="12" r="5"/>',
  custom: '<path d="M6 21V4h10l-2 4 2 4H6"/>',
}
const empty = { type: 'FeatureCollection', features: [] }
export default function WorldMap(props) {
  const w = useWords(),
    host = useRef(null),
    ink = useRef(null),
    state = useRef(props)
  const [map, ready] = useState(null),
    [broken, fail] = useState(false),
    [height, altitude] = useState(null),
    [missing, notify] = useState('')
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
        // Open on Agadir
        center: [-9.598, 30.427],
        zoom: 11,
        minZoom: 0,
        maxZoom: 18,
        attributionControl: false,
        renderWorldCopies: false,
        dragRotate: false,
        touchPitch: false,
        maxPitch: 0,
        canvasContextAttributes: { preserveDrawingBuffer: false },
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
          /satellite|topo|ArcGIS|tile.opentopo|dem|terrarium/i.test(name) &&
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
        // Calques opérationnels : zones de surveillance et tracé de mesure.
        m.addSource('gm-zones', source(empty))
        m.addLayer({ id: 'gm-zones-fill', type: 'fill', source: 'gm-zones', paint: { 'fill-color': '#2f8f5f', 'fill-opacity': 0.16 } })
        m.addLayer({ id: 'gm-zones-line', type: 'line', source: 'gm-zones', paint: { 'line-color': '#3fae77', 'line-width': 1.6 } })
        m.addSource('gm-measure', source(empty))
        m.addLayer({ id: 'gm-measure-line', type: 'line', source: 'gm-measure', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#ffffff', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } })
        m.addLayer({ id: 'gm-measure-dots', type: 'circle', source: 'gm-measure', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 5, 'circle-color': '#1f5a3d', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } })
        ready(m)
      })
      const draw = () => {
        const s = state.current
        drawLabels(
          m,
          ink.current,
          s.places,
          s.layers.hydro,
          s.layers.admin,
          local,
        )
      }
      m.on('move', draw)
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
  useEffect(() => {
    if (!map) return
    const controller = new AbortController()
    let grid
    const showHeight = () => {
      const { lat, lng } = map.getCenter()
      altitude(elevation(grid, [lat, lng]))
    }
    const inAtlas = ({ lat, lng }) =>
      pixel([lat, lng]).every((x) => x >= 0 && x < 1792)
    function load() {
      if (grid || !inAtlas(map.getCenter())) return
      grid = []
      fetch(atlas, { signal: controller.signal })
        .then((r) => r.arrayBuffer())
        .then((b) => {
          if (!controller.signal.aborted && b.byteLength === 1792 * 1792 * 2) {
            grid = new Int16Array(b)
            showHeight()
          }
        })
        .catch(() => {})
    }
    load()
    map.on('moveend', load)
    map.on('move', showHeight)
    return () => {
      controller.abort()
      map.off('moveend', load)
      map.off('move', showHeight)
    }
  }, [map])
  const { base, places, layers, fly, pin, quakes, markers, zones, measure, tilt } = props
  useEffect(() => {
    if (!map) return
    const show = (id, on) =>
      map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
    show('satellite', base === 'satellite')
    show('roads', base === 'satellite')
    show('names', base === 'satellite')
    show('topo', base === 'topo')
    show('regions', layers.regions)
    show('provinces', layers.admin)
    if (layers.lines && !map.getSource('lines')) {
      map.addSource('lines', { ...source(contours), tolerance: 0.6 })
      map.addLayer(
        {
          id: 'lines',
          type: 'line',
          source: 'lines',
          minzoom: 6,
          layout: { 'line-join': 'round' },
          paint: {
            'line-color': base === 'topo' ? '#643616' : '#fff1c9',
            'line-width': [
              'case',
              ['==', ['%', ['get', 'm'], 1000], 0],
              1.45,
              0.75,
            ],
            'line-opacity': [
              'interpolate',
              ['linear'],
              ['zoom'],
              6,
              0.38,
              9,
              0.84,
            ],
          },
        },
        'quakes',
      )
    }
    if (map.getLayer('lines')) {
      map.setPaintProperty(
        'lines',
        'line-color',
        base === 'topo' ? '#643616' : '#fff1c9',
      )
      show('lines', layers.lines)
    }
    show('rivers', layers.hydro)
    show('quakes', layers.quakes)
    if (layers.admin && !map.getSource('communes')) {
      map.addSource('communes', source(communesUrl))
      map.addLayer({
        id: 'communes',
        type: 'line',
        source: 'communes',
        minzoom: 7,
        paint: {
          'line-width': 1,
          'line-color': '#b6c2ff',
          'line-opacity': 0.85,
        },
      })
    }
    if (map.getLayer('communes')) show('communes', layers.admin)
    show('shade', layers.terrain)
    if (quakes) map.getSource('quakes').setData(quakes)
    map.fire('move')
  }, [map, base, layers, quakes, places])
  useEffect(() => {
    if (!map || !fly) return
    map.flyTo({
      ...fly,
      duration:
        document.documentElement.dataset.motion === 'reduced' ||
        matchMedia('(prefers-reduced-motion:reduce)').matches
          ? 0
          : (fly.duration ?? 1500),
    })
  }, [map, fly])
  useEffect(() => {
    if (!map || !pin) return
    const el = document.createElement('div')
    el.className = 'eg-pin'
    el.style.width = el.style.height = '18px'
    const marker = new ml.Marker({ element: el })
      .setLngLat([pin.lng, pin.lat])
      .addTo(map)
    return () => marker.remove()
  }, [map, pin])
  // Repères HTML (missions, unités, points d'intérêt, repères personnels).
  const markKey = JSON.stringify((markers || []).map((k) => [k.id, k.lat, k.lng, k.label, k.active]))
  useEffect(() => {
    if (!map) return
    const list = (state.current.markers || []).map((k) => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = `gm-mk gm-mk-${k.kind}${k.active ? ' is-active' : ''}`
      el.title = k.title || k.label
      el.innerHTML = `<span class="gm-mk-pin"><svg viewBox="0 0 24 24" aria-hidden="true">${MARK_ICON[k.kind] || MARK_ICON.poi}</svg></span>`
      if (k.label) {
        const tag = document.createElement('span')
        tag.className = 'gm-mk-label'
        tag.textContent = k.label
        el.append(tag)
      }
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        state.current.onMarker?.(k)
      })
      return new ml.Marker({ element: el, anchor: 'left', offset: [-14, 0] }).setLngLat([k.lng, k.lat]).addTo(map)
    })
    return () => list.forEach((mk) => mk.remove())
  }, [map, markKey])
  useEffect(() => {
    map?.getSource('gm-zones')?.setData(zones || empty)
  }, [map, zones])
  useEffect(() => {
    const pts = measure || []
    map?.getSource('gm-measure')?.setData({
      type: 'FeatureCollection',
      features: [
        ...pts.map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })),
        ...(pts.length > 1 ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: pts.map((p) => [p.lng, p.lat]) } }] : []),
      ],
    })
  }, [map, measure])
  // Vue 3D : inclinaison + relief (MNT), retour à plat sinon.
  useEffect(() => {
    if (!map) return
    if (tilt) {
      map.setMaxPitch(70)
      map.dragRotate.enable()
      try {
        map.setTerrain({ source: 'dem', exaggeration: 1.4 })
      } catch {
        /* relief indisponible : inclinaison seule */
      }
      map.easeTo({ pitch: 58, duration: 900 })
      return
    }
    try {
      map.setTerrain(null)
    } catch {
      /* déjà à plat */
    }
    if (map.getPitch() === 0) {
      map.setMaxPitch(0)
      map.dragRotate.disable()
      return
    }
    map.once('moveend', () => {
      if (state.current.tilt) return
      map.setMaxPitch(0)
      map.dragRotate.disable()
    })
    map.easeTo({ pitch: 0, bearing: 0, duration: 600 })
  }, [map, tilt])
  return (
    <>
      <div ref={host} className="earth-host" />
      <canvas ref={ink} />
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
          {w('Couverture incomplète', 'تغطية ناقصة', 'Partial coverage')} ×
        </button>
      )}
    </>
  )
}
