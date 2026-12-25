// Notifications « toast » : file globale minimale, sans dépendance.
// toast('Mission enregistrée', { tone: 'success' | 'error' | 'info' })
let items = []
let seq = 0
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn(items))

export function subscribeToasts(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function dismissToast(id) {
  items = items.map((t) => (t.id === id ? { ...t, leaving: true } : t))
  emit()
  setTimeout(() => {
    items = items.filter((t) => t.id !== id)
    emit()
  }, 200)
}

export function toast(message, { tone = 'success', duration = 4500 } = {}) {
  const id = ++seq
  items = [...items.slice(-3), { id, message, tone }]
  emit()
  if (duration) setTimeout(() => dismissToast(id), duration)
  return id
}
