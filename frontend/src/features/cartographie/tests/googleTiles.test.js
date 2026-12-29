import assert from 'node:assert/strict'
import test from 'node:test'
import { credits, openSession, tileUrl } from '../services/googleTiles.js'

function answer(status, body) {
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push([url, options])
    return new Response(JSON.stringify(body), { status })
  }
  return calls
}

test('google session asks for satellite tiles and builds the tile address', async () => {
  const calls = answer(200, { session: 's/1', tileWidth: 256 })
  assert.deepEqual(await openSession('cle-fictive'), { session: 's/1', tileSize: 256 })
  assert.equal(JSON.parse(calls[0][1].body).mapType, 'satellite')
  assert.equal(
    tileUrl('cle-fictive', 's/1'),
    'https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=s%2F1&key=cle-fictive',
  )
})

test('google errors never repeat the key', async () => {
  answer(403, { error: { message: 'cle-fictive refusée' } })
  await assert.rejects(openSession('cle-fictive'), (e) => e.message === 'Google Maps 403')
})

test('google credits stay inside the accepted bounds', async () => {
  const calls = answer(200, { copyright: 'Mention fictive' })
  const view = { zoom: 25, north: 95, south: -95, east: 200, west: -200 }
  assert.equal(await credits('cle-fictive', 's', view), 'Mention fictive')
  const sent = new URL(calls[0][0]).searchParams
  assert.deepEqual(['zoom', 'north', 'south', 'east', 'west'].map((k) => Number(sent.get(k))), [22, 89.9, -89.9, 180, -180])
})
