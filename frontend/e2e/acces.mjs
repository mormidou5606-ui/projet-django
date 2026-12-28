// Connexion, permissions et affichage mobile.
import { BASE, button, end, expect, session, step, text } from './outils.mjs'

const rien = await session('rien')
const lect = await session('lect')
const op = await session('op')
const admin = await session('admin')

await step('mauvais mot de passe : message, sans connexion', async () => {
  const p = await rien.context().browser().newPage()
  await p.goto(BASE + '/login')
  await p.locator('form input').first().fill('chef.e2e')
  await p.fill('input[type=password]', 'faux')
  await p.press('input[type=password]', 'Enter')
  await p.locator('[role=alert]').first().waitFor()
  expect(p.url().endsWith('/login'), 'toujours sur la page de connexion')
  await p.close()
})
await step('sans habilitation : liste vide et fiche introuvable', async () => {
  await rien.goto(BASE + '/missions')
  await text(rien, 'Aucune mission dans votre périmètre.')
  await rien.goto(BASE + '/missions/999999')
  await text(rien, 'Mission introuvable.')
})
await step('sans habilitation : ni ajout ni import de site', async () => {
  await rien.goto(BASE + '/globe')
  await button(rien, 'Sites FA').click()
  await text(rien, 'site(s) sur')
  expect(!(await button(rien, 'Importer').count()), 'import absent')
})
await step('lecteur : formulaire refusé', async () => {
  await lect.goto(BASE + '/missions/nouvelle')
  await text(lect, /pas le droit/)
})
await step('opérateur : crée, mais n’exporte pas', async () => {
  await op.goto(BASE + '/missions')
  await button(op, 'Nouvelle mission').waitFor()
  expect(!(await button(op, 'Export').count()), 'export absent')
})
await step('équipes : modifiables par l’administrateur seulement', async () => {
  for (const [page, writable] of [[admin, true], [rien, false]]) {
    await page.goto(BASE + '/equipes')
    await page.locator('table tbody tr').first().waitFor()
    const n = await page.locator('table').getByRole('button', { name: /Modifier|Supprimer/ }).count()
    expect(n > 0 === writable, writable ? 'boutons présents' : 'lecture seule')
  }
})
await step('mobile : aucune page ne déborde', async () => {
  await op.setViewportSize({ width: 390, height: 844 })
  for (const path of ['/missions', '/missions/nouvelle', '/globe', '/equipes']) {
    await op.goto(BASE + path)
    await op.waitForTimeout(1200)
    const extra = await op.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(extra <= 1, `${path} sans débordement, obtenu ${extra} px`)
  }
  await op.setViewportSize({ width: 1400, height: 900 })
})
await step('déconnexion, puis page protégée', async () => {
  await op.goto(BASE + '/missions')
  await op.locator('.topnav-avatar-button').click()
  await op.getByRole('menuitem', { name: /connexion/i }).click()
  await op.waitForURL('**/login')
  await op.goto(BASE + '/missions')
  await op.waitForURL('**/login')
})
await end()
