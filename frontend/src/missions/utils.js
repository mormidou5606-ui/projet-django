// Utilitaires partagés du module « Gestion des missions » (formatage, styles).
import { btnGhost } from '../components/ui'
export { localStamp as nowStamp } from './services/time.js'

const LOCALE = 'fr-FR' // interface en français uniquement

export const formatDateTime = (v) => (v ? new Date(v).toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' }) : '—')
export const formatDate = (d) => (d ? new Date(d + 'T00:00').toLocaleDateString(LOCALE) : '—')
export const formatSize = (b = 0) => (b < 1048576 ? Math.ceil(b / 1024) + ' Ko' : (b / 1048576).toFixed(1) + ' Mo')

// Bouton secondaire « destructif » (retirer, refuser, annuler).
export const btnDanger = { ...btnGhost, color: '#c24a4a', borderColor: 'rgba(214,83,83,.45)' }
