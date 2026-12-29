// MapLibre configuré une seule fois : feuille de style et worker servis par Vite.
import { setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerURL from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

setWorkerUrl(workerURL)

export * from 'maplibre-gl'
