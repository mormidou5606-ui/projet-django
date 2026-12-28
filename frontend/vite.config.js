import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Services publics appelés par la carte (tuiles, relief, séismes, météo, recherche de lieux).
const TILES = 'https://tiles.openfreemap.org https://tile.googleapis.com https://services.arcgisonline.com https://a.tile.opentopomap.org https://s3.amazonaws.com'
const DATA = 'https://earthquake.usgs.gov https://eonet.gsfc.nasa.gov https://api.open-meteo.com https://geocoding-api.open-meteo.com https://nominatim.openstreetmap.org'
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${TILES}`,
  "font-src 'self' data:",
  `connect-src 'self' blob: ${TILES} ${DATA}`,
  "worker-src 'self' blob:",
  'frame-src blob:',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

// Ajoutée à la version de production seulement : Vite injecte des scripts en ligne en développement.
// `frame-ancestors` est ignoré dans une balise meta : il relève du serveur web.
const csp = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
}

export default defineConfig({
  plugins: [react(), csp],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.DJANGO_DEV_URL || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
