// Parcours dans un vrai navigateur, contre un vrai serveur et une base PostgreSQL jetable :
//   npm run test:e2e            tous les parcours
//   npm run test:e2e -- sites   un seul
// La base, les pièces jointes et la version compilée sont temporaires, puis supprimées.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const front = join(here, '..')
const back = join(front, '..', 'backend')
const python = [process.env.PYTHON, ...['.venv312', '.venv'].flatMap((v) => [join(back, v, 'Scripts/python.exe'), join(back, v, 'bin/python')])].find((p) => p && existsSync(p)) || 'python'
const [API, WEB] = [8011, 5184]
const DB = `e2e_${process.pid}`
const temp = mkdtempSync(join(tmpdir(), 'e2e-fa-'))
const env = { ...process.env, PYTHONUTF8: '1', DB_NAME: DB, DOCUMENTS_ROOT: join(temp, 'documents'), DATA_ORIGIN: 'unverified', DJANGO_DEBUG: 'True' }
const vite = join(front, 'node_modules/vite/bin/vite.js')
const dist = join(temp, 'dist')
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['acces', 'missions', 'sites']

function manage(args, more = {}) {
  const r = spawnSync(python, ['manage.py', ...args], { cwd: back, env: { ...env, ...more }, encoding: 'utf8' })
  if (r.status) throw new Error(`manage.py ${args[0]} :\n${r.stderr.trim().split('\n').slice(-5).join('\n')}`)
}
// La création et la suppression passent par la base habituelle, sans rien y écrire.
const sql = (query) =>
  manage(['shell', '-v0', '-c', `from django.conf import settings as s\nfrom django.db import connection as c\nc.ensure_connection(); c.connection.autocommit = True\nc.cursor().execute(f"""${query}""")`], { DB_NAME: process.env.DB_NAME })

const servers = []
function serve(command, args, cwd, more = {}) {
  const child = spawn(command, args, { cwd, env: { ...env, ...more }, stdio: 'ignore' })
  servers.push(child)
}
async function ready(url) {
  for (let i = 0; i < 60; i++) {
    if (await fetch(url).then(() => true, () => false)) return
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`${url} ne répond pas.`)
}
const run = (name) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [join(here, `${name}.mjs`)], { env: { ...env, E2E_URL: `http://127.0.0.1:${WEB}` } })
    let output = ''
    child.stdout.on('data', (d) => (output += d))
    child.stderr.on('data', (d) => (output += d))
    child.on('close', (code) => {
      console.log(`\n--- ${name} ---\n${output.trim()}`)
      resolve(code)
    })
  })

let code = 1
try {
  for (const port of [API, WEB]) {
    if (await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)) throw new Error(`Le port ${port} est déjà utilisé.`)
  }
  // La compilation avance pendant la préparation de la base.
  const building = new Promise((r) => spawn(process.execPath, [vite, 'build', '--outDir', dist, '--logLevel', 'error'], { cwd: front, stdio: 'inherit' }).on('close', r))
  sql(`CREATE DATABASE ${DB} TEMPLATE {s.DATABASES['default']['TEST']['TEMPLATE'] or 'template1'}`)
  manage(['migrate', '-v0'])
  manage(['importer_territoire'])
  manage(['importer_referentiels'])
  manage(['shell', '-v0', '-c', `exec(open(r"${join(here, 'donnees.py')}", encoding="utf8").read(), {})`])
  if (await building) throw new Error('La compilation du frontend a échoué.')
  serve(python, ['manage.py', 'runserver', `127.0.0.1:${API}`, '--noreload'], back)
  serve(process.execPath, [vite, 'preview', '--outDir', dist, '--host', '127.0.0.1', '--port', String(WEB), '--strictPort'], front, { DJANGO_DEV_URL: `http://127.0.0.1:${API}` })
  await Promise.all([ready(`http://127.0.0.1:${API}/api/teams/`), ready(`http://127.0.0.1:${WEB}/`)])
  code = Math.max(...(await Promise.all(names.map(run))))
} catch (e) {
  console.error(e.message)
} finally {
  await Promise.all(servers.map((s) => new Promise((r) => (s.exitCode !== null ? r() : (s.on('close', r), s.kill())))))
  try {
    sql(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`)
  } catch (e) {
    console.error(`Base ${DB} à supprimer à la main. ${e.message}`)
  }
  rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
}
process.exit(code)
