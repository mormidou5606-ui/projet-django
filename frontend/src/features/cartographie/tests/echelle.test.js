import test from 'node:test'
import assert from 'node:assert/strict'
import { approche, emprise, ZOOM_PRES, ZOOM_VISIBLE } from '../utils/echelle.js'

test('quelques clics suffisent pour passer du pays au lieu de la mission', () => {
  let zoom = 4.5,
    clics = 0
  while (zoom < ZOOM_VISIBLE) {
    zoom = approche(zoom)
    clics++
  }
  assert.ok(clics <= 4)
  assert.equal(approche(19), ZOOM_PRES)
})

test('la zone à glisser suit le modèle : double à chaque zoom, réduite au sol vue de dessus', () => {
  const agent = { sol: [0.7, 0.5], hauteur: 1.8 }
  const [largeur, hauteur] = emprise(agent, 30, 20, 90)
  assert.ok(Math.abs(emprise(agent, 30, 21, 90)[0] / largeur - 2) < 1e-9)
  assert.ok(hauteur > largeur)
  assert.ok(emprise(agent, 30, 20, 0)[1] < largeur)
})
