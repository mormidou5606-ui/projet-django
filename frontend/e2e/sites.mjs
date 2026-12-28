// Sites FA : import, saisie, erreurs du serveur, exports et archivage.
import { BASE, button, dialog, end, expect, field, save, session, step, text } from './outils.mjs'

const CSV = 'nom;categorie;source;latitude;longitude\nSite fictif E2E;sante;Test fictif;30,4;-8,9\nSans source;sante;;;\n'
const admin = await session('admin')
const panel = admin.locator('.fa-panel li')
const confirm = () => button(dialog(admin), 'Enregistrer').click()
await admin.goto(BASE + '/globe')
await button(admin, 'Sites FA').click()

await step('import : aperçu, ligne invalide signalée, confirmation', async () => {
  await button(admin, 'Importer').click()
  await dialog(admin).locator('input[type=file]').setInputFiles({ name: 'sites.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
  await text(admin, /Rien n’est encore enregistré/)
  expect(await button(admin, /^Importer \(1\)/).isDisabled(), 'import bloqué par la ligne invalide')
  await admin.locator('.poi-check input').check()
  await button(admin, /^Importer \(1\)/).click()
  await text(admin, '1 site(s) importé(s).')
})
await step('ajout : position hors du Maroc refusée, puis corrigée', async () => {
  await button(admin, 'Ajouter').click()
  const form = dialog(admin)
  await field(form, 'Nom').fill('Centre fictif')
  await field(form, 'Catégorie').selectOption('formation')
  await field(form, 'Source').fill('Test fictif')
  await field(form, 'Latitude').fill('10')
  await field(form, 'Longitude').fill('10')
  await confirm()
  await text(admin, /hors des 12 régions/)
  await field(form, 'Latitude').fill('30.5')
  await field(form, 'Longitude').fill('-8.7')
  await confirm()
  await text(admin, '2 site(s) sur 2')
})
await step('modification depuis la carte', async () => {
  await panel.getByRole('button', { name: /Centre fictif/ }).first().click()
  await button(admin.locator('.gm-popup'), 'Modifier').click()
  await field(dialog(admin), 'Nom').fill('Centre fictif modifié')
  await confirm()
  await panel.filter({ hasText: 'Centre fictif modifié' }).waitFor()
})
await step('exports Excel, CSV et GeoJSON', async () => {
  for (const [name, extension] of [['Excel', '.xlsx'], ['CSV', '.csv'], ['GeoJSON', '.geojson']]) {
    const file = await save(admin, () => button(admin.locator('.fa-export'), name).click())
    expect(file.endsWith(extension), `fichier ${extension}, obtenu ${file}`)
  }
})
await step('archivage puis restauration', async () => {
  await button(admin.locator('.gm-popup'), 'Archiver').click()
  await text(admin, '1 site(s) sur 1')
  await admin.getByLabel('Sites archivés').check()
  const row = panel.filter({ hasText: 'Centre fictif modifié' })
  await row.getByRole('button').first().click()
  await button(row, 'Restaurer').click()
  await text(admin, '0 site(s) sur 0')
  await admin.getByLabel('Sites archivés').uncheck()
  await text(admin, '2 site(s) sur 2')
})
await end()
