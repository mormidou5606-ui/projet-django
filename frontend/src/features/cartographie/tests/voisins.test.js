import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { contains } from '../utils/geo.js'

const { features } = JSON.parse(readFileSync(new URL('../data/voisins.geojson', import.meta.url)))
const covered = (point) => features.some((f) => ['mer', 'terre'].includes(f.properties.nature) && contains(f.geometry, point))

test('le voile couvre les voisins, jamais le Maroc', () => {
  const morocco = { Tanger: [35.76, -5.83], Oujda: [34.68, -1.91], Figuig: [32.11, -1.23], Agadir: [30.42, -9.6], Laâyoune: [27.15, -13.2], Smara: [26.74, -11.67], Dakhla: [23.7, -15.93], Aousserd: [22.55, -14.33] }
  for (const [name, point] of Object.entries(morocco)) assert.equal(covered(point), false, name)
  const outside = { Alger: [36.75, 3.06], Tlemcen: [34.88, -1.32], Tindouf: [27.67, -8.15], Séville: [37.39, -5.99], Nouadhibou: [20.93, -17.03], Canaries: [28.1, -15.4], Atlantique: [30, -20] }
  for (const [name, point] of Object.entries(outside)) assert.equal(covered(point), true, name)
})
