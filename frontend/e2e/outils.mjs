// Outils communs aux parcours : navigateur, connexion, étapes et saisie des formulaires.
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'

export const BASE = process.env.E2E_URL
export const PDF = { name: 'ordre.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%fictif\n%%EOF\n') }
const PASSWORD = 'Fictif-e2e-2026'

// E2E_BROWSER (chemin d'un Chromium), navigateur de Playwright, sinon Edge ou Chrome installé.
async function open() {
  const args = ['--enable-unsafe-swiftshader']
  const path = process.env.E2E_BROWSER || chromium.executablePath()
  if (existsSync(path)) return chromium.launch({ args, executablePath: path })
  return chromium.launch({ args, channel: 'msedge' }).catch(() => chromium.launch({ args, channel: 'chrome' }))
}
const browser = await open()
const errors = new Set()
let failed = 0,
  passed = 0

export async function session(name, viewport = { width: 1400, height: 900 }) {
  const page = await (await browser.newContext({ viewport, locale: 'fr-FR' })).newPage()
  page.setDefaultTimeout(15000)
  page.on('dialog', (d) => d.accept())
  page.on('pageerror', (e) => errors.add(`${name} : ${e.message.slice(0, 200)}`))
  await page.goto(BASE + '/login')
  await page.locator('form input').first().fill(name + '.e2e')
  await page.fill('input[type=password]', PASSWORD)
  await page.press('input[type=password]', 'Enter')
  await page.waitForURL((u) => !u.pathname.startsWith('/login'))
  return page
}

export async function step(label, run) {
  try {
    await run()
    passed++
    console.log(`OK   ${label}`)
  } catch (e) {
    failed++
    console.log(`KO   ${label} : ${String(e.message).split('\n').slice(0, 4).join(' | ')}`)
  }
}
export const expect = (value, message) => {
  if (!value) throw new Error('attendu : ' + message)
}
export async function end() {
  for (const e of errors) console.log(`KO   exception dans la page, ${e}`)
  console.log(`${passed} étape(s) réussie(s), ${failed + errors.size} échec(s)`)
  await browser.close()
  process.exit(failed + errors.size ? 1 : 0)
}

export const field = (root, label) => root.locator('label', { hasText: label }).locator('input,select,textarea').first()
export const button = (root, name) => root.getByRole('button', { name })
export const dialog = (page) => page.locator('[role=dialog]')
export const next = (page) => button(page, 'Suivant').click()
export const text = (page, value) => page.getByText(value).first().waitFor()
export async function save(page, action) {
  const [file] = await Promise.all([page.waitForEvent('download'), action()])
  return file.suggestedFilename()
}
// Date et heure locales, décalées de `days` jours, au format des champs datetime-local.
export const at = (days) => new Date(Date.now() + days * 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16)

// Un modèle 3D doit couvrir une part visible de la carte : un canvas vide ne suffit pas.
export async function colored(page, box) {
  const image = (await page.screenshot({ clip: box })).toString('base64')
  return page.evaluate(async (data) => {
    // La CSP interdit fetch() sur une adresse data:, mais autorise les images.
    const bitmap = Object.assign(new Image(), { src: 'data:image/png;base64,' + data })
    await bitmap.decode()
    const ctx = Object.assign(document.createElement('canvas'), { width: bitmap.width, height: bitmap.height }).getContext('2d')
    ctx.drawImage(bitmap, 0, 0)
    const { data: px } = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
    const seen = new Set()
    for (let i = 0; i < px.length; i += 4) seen.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4))
    return seen.size
  }, image)
}
