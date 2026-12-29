// Champs datetime-local : heure locale à l’écran, instant UTC à l’envoi.
export function localInput(iso) {
  if (!iso) return ''
  const instant = new Date(iso)
  if (!Number.isFinite(instant.getTime())) return ''
  return new Date(instant.getTime() - instant.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}
export function saveInstant(value, original) {
  if (!value) return null
  return original && localInput(original) === value
    ? original
    : new Date(value).toISOString()
}
