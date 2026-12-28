import test from 'node:test'
import assert from 'node:assert/strict'
import { contenu, correspond, entree } from './contenu.js'
import { disposer, FORMES } from './formes.js'
import { ajouter, alleger, cercle, decaler, milieu, tracer } from './zones.js'
import { zoneCroisee } from '../../missions/services/missionValidation.js'

test('palette : ordre du serveur, entrées sans modèle ou indisponibles inactives', () => {
  const palette = contenu({
    grades: [
      { code: 'ip_1', libelle: 'Inspecteur principal de 1ère classe', corps: 'Inspecteurs principaux', modele: 'colonel' },
      { code: 'mokhazni', libelle: 'Mokhazni', corps: 'Hommes de rang', modele: null },
    ],
    vehicleTypes: [
      { value: 'minibus', label: 'Minibus', modele: 'fourgon', total: 2, disponibles: 1 },
      { value: 'citerne', label: 'Camion-citerne', modele: 'fourgon', total: 1, disponibles: 0 },
      { value: 'ambulance', label: 'Ambulance', modele: null, total: 1, disponibles: 1 },
      { value: 'tout_terrain', label: 'Véhicule tout-terrain 4x4', modele: 'fourgon', total: 0, disponibles: 0 },
    ],
    generiques: [{ modele: 'agent', categorie: 'personnel', libelle: 'Agent FA' }, { modele: 'fourgon', categorie: 'vehicule', libelle: 'Fourgon FA' }],
  })
  assert.deepEqual(palette.personnel.map((g) => g.nom), ['Inspecteurs principaux', 'Hommes de rang'])
  assert.deepEqual(palette.vehicules.map((v) => v.nom), ['Fourgon FA', 'Minibus', 'Camion-citerne', 'Ambulance'])
  const forme = entree(palette, 'forme:v|grade:ip_1')
  assert.deepEqual([forme.grade, forme.points.length, forme.agent], ['ip_1', 5, 'Inspecteur principal de 1ère classe'])
  for (const cle of ['forme:v', 'forme:v|grade:mokhazni']) assert.equal(entree(palette, cle), undefined)
  assert.equal(entree(palette, 'grade:ip_1').modele, 'colonel')
  assert.equal(entree(palette, 'vehicule:minibus').note, '1 disponible sur 2')
  for (const cle of ['grade:mokhazni', 'vehicule:citerne', 'vehicule:ambulance']) assert.equal(entree(palette, cle), undefined)
  assert.ok(correspond('Échelon', 'ech') && correspond('Moussaïd de 1ère classe', 'moussaid de 1ere') && correspond('Véhicule tout-terrain', 'VEHICULE') && !correspond('Minibus', 'agent'))
})

test('formes : huit dispositions dans la grille', () => {
  assert.equal(FORMES.length, 8)
  for (const { points } of FORMES) assert.ok(points.every((p) => p.every((n) => n >= 0 && n <= 40)))
})

test('formes : agents placés en mètres, dans le sens de l’écran', () => {
  const ou = { lat: 30, lng: -9 }
  const [a, b] = disposer([[0, 20], [40, 20]], ou)
  assert.ok(Math.abs((b.lng - a.lng) * 111195 * Math.cos(Math.PI / 6) - 24) < 0.01 && Math.abs(a.lat - ou.lat) < 1e-9)
  // Carte tournée vers l'est : la droite de l'écran est au sud.
  const [, sud] = disposer([[0, 20], [40, 20]], ou, 90)
  assert.ok(sud.lat < ou.lat && Math.abs(sud.lng - ou.lng) < 1e-9)
})

test('zones : des points cliqués dans le désordre ne croisent jamais les côtés', () => {
  const [a, b, c, d] = [[-9.6, 30.4], [-9.5, 30.4], [-9.5, 30.5], [-9.6, 30.5]]
  assert.deepEqual([a, b, c, d].reduce(ajouter, []), [a, b, c, d]) // l'ordre des clics est gardé
  const zone = [a, c, b, d].reduce(ajouter, [])
  assert.equal(zone.length, 4)
  assert.ok(!zoneCroisee(zone))
  let pire = []
  for (let i = 0; i < 40; i++) pire = ajouter(pire, [-9.5 + Math.sin(i * 7.3) / 20, 30.4 + Math.cos(i * 3.1) / 20])
  assert.ok(!zoneCroisee(pire))
})
test('zones : cercle, tracé libre allégé et déplacement', () => {
  const centre = [-9.54, 30.42]
  const rond = cercle(centre, [-9.53, 30.42])
  assert.equal(rond.length, 48)
  assert.ok(!zoneCroisee(rond))
  assert.ok(Math.abs(milieu(rond).lat - centre[1]) < 1e-6)
  const main = Array.from({ length: 900 }, (_, i) => [-9.5 + 0.02 * Math.cos(i / 150) + 0.0003 * Math.sin(i), 30.4 + 0.02 * Math.sin(i / 150)])
  const libre = alleger(main)
  assert.ok(libre.length > 8 && libre.length <= 60)
  assert.equal(tracer('rectangle', [centre, [0, 0], [-9.5, 30.5]]).length, 4)
  assert.deepEqual(tracer('cercle', [centre]), [])
  assert.deepEqual(decaler([centre], 0.01, -0.01), [[-9.53, 30.41]])
})
