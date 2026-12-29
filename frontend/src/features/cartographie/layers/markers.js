// Repères HTML de la carte principale.
import { Marker } from '../services/maplibre.js'

// Icônes des repères (SVG en ligne, couleur héritée).
const MARK_ICON = {
  mission: '<path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z"/>',
  poi: '<circle cx="12" cy="12" r="5"/>',
  unite: '<path d="M5 2h2v2h12l-3 4.5L19 13H7v9H5z"/>',
  custom: '<path d="M6 21V4h10l-2 4 2 4H6"/>',
  'fa-inspection': '<path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z"/>',
  'fa-commandement': '<path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z"/>',
  'fa-administration': '<path d="M12 2l10 6v2H2V8zM4 11h3v7H4zm6.5 0h3v7h-3zM17 11h3v7h-3zM2 19h20v3H2z"/>',
  'fa-unite': '<path d="M5 2h2v2h12l-3 4.5L19 13H7v9H5z"/>',
  'fa-formation': '<path d="M12 3L1 9l11 6 9-4.9V17h2V9zM5 13.2V17c0 1.7 3.1 4 7 4s7-2.3 7-4v-3.8l-7 3.8z"/>',
  'fa-service': '<path d="M5 2h10l5 5v15H5zm3 8v2h9v-2zm0 4v2h9v-2z" fill-rule="evenodd"/>',
  'fa-sante': '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  'fa-social': '<path d="M12 3l10 9h-3v9h-5v-6h-4v6H5v-9H2z"/>',
}

// Repère cliquable avec son étiquette, déjà posé sur la carte.
export function createMarker(map, k, onClick) {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = `gm-mk gm-mk-${k.kind}${k.active ? ' is-active' : ''}${k.modele ? ' gm-mk-3d' : ''}${k.dim ? ' is-dim' : ''}`
  el.title = k.title || k.label
  el.innerHTML = `<span class="gm-mk-pin"><svg viewBox="0 0 24 24" aria-hidden="true">${MARK_ICON[k.kind] || MARK_ICON.poi}</svg></span>`
  if (k.color) el.style.setProperty('--fa', k.color)
  if (k.label) {
    const tag = document.createElement('span')
    tag.className = 'gm-mk-label'
    tag.textContent = k.label
    el.append(tag)
  }
  el.addEventListener('click', (e) => {
    e.stopPropagation()
    onClick(k)
  })
  return new Marker({ element: el, anchor: 'left', offset: [-14, 0], opacity: k.dim ? '0.38' : '1' }).setLngLat([k.lng, k.lat]).addTo(map)
}
