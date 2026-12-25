// Utilitaires partagés du module « Gestion des missions » (formatage, styles).
import { btnGhost } from '../components/ui'
export { localStamp as nowStamp } from './services/time.js'

const LOCALE = 'fr-FR' // interface en français uniquement

export const formatDateTime = (v) => (v ? new Date(v).toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' }) : '—')
export const formatDate = (d) => (d ? new Date(d + 'T00:00').toLocaleDateString(LOCALE) : '—')
export const formatSize = (b = 0) => (b < 1048576 ? Math.ceil(b / 1024) + ' Ko' : (b / 1048576).toFixed(1) + ' Mo')

// Fichier choisi -> descripteur conservé dans les données mock (lien local pour la consultation).
export const toDoc = (f) => (f instanceof File ? { name: f.name, type: f.type, size: f.size, url: URL.createObjectURL(f) } : f)

// Bouton secondaire « destructif » (retirer, refuser, annuler).
export const btnDanger = { ...btnGhost, color: '#c24a4a', borderColor: 'rgba(214,83,83,.45)' }

// Export CSV (séparateur « ; », BOM UTF-8 pour Excel) des lignes affichées.
export function downloadCsv(filename, columns, rows) {
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const lines = [columns.map((c) => cell(c.label)), ...rows.map((r) => columns.map((c) => cell(c.value(r))))]
  const blob = new Blob(['\ufeff' + lines.map((l) => l.join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
