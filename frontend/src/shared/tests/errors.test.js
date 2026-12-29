import test from 'node:test'
import assert from 'node:assert/strict'
import { toError } from '../api/errors.js'

const http = (status, data, headers = {}) => toError({ isAxiosError: true, response: { status, data, headers } })

test('erreurs par champ : message lisible et champs conservés', () => {
  const e = http(400, { errors: { staff: ['Trop petit.'], commune: 'Commune inconnue.' } })
  assert.deepEqual(e.fields, { staff: 'Trop petit.', commune: 'Commune inconnue.' })
  assert.equal(e.message, 'Trop petit. Commune inconnue.')
  assert.equal(http(400, { errors: { incidents: [{}, { text: ['Obligatoire.'] }] } }).fields.incidents, 'Obligatoire.')
})

test('refus, conflit, limite, panne et réseau', () => {
  assert.equal(http(403, { detail: 'Action non autorisée.' }).message, 'Action non autorisée.')
  assert.equal(http(409, { errors: { detail: ['Version dépassée.'] } }).message, 'Version dépassée.')
  assert.deepEqual(http(400, { errors: { non_field_errors: ['Doublon.'] } }).fields, {})
  assert.match(http(429, {}, { 'retry-after': '12' }).message, /12 s/)
  assert.match(http(500, '<html>trace</html>').message, /^Erreur du serveur/)
  assert.match(http(404, '<html>').message, /404/)
  assert.match(toError({ isAxiosError: true }).message, /injoignable/)
  const own = new Error('déjà prêt')
  assert.equal(toError(own), own)
})
