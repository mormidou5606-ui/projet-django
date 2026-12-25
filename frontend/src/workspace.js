export const startPages = {
  '/globe': 'globe',
  '/equipes': 'equipes',
  '/utilisateurs': 'utilisateurs',
}
export const startPage = (path) =>
  Object.hasOwn(startPages, path) ? path : '/'
export function normalize(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/ـ/g, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase()
}
export function matches(value, query) {
  const text = normalize(value)
  return normalize(query)
    .split(/\s+/)
    .every((part) => text.includes(part))
}
export function tableValue(row, key) {
  const value = row[key]
  if (Array.isArray(value)) return value.length
  if (key === 'profile') return value?.role
  if (value && typeof value === 'object')
    return value.name ?? value.username ?? value.title
  return value
}
export function orderRows(rows, key, desc, lang) {
  if (!key) return rows
  const collator = new Intl.Collator(lang, {
    numeric: true,
    sensitivity: 'base',
  })
  return [...rows].sort((a, b) => {
    const left = tableValue(a, key),
      right = tableValue(b, key)
    if (left == null || left === '' || right == null || right === '')
      return (
        Number(left == null || left === '') -
        Number(right == null || right === '')
      )
    return (
      (desc ? -1 : 1) *
      (typeof left === 'number' && typeof right === 'number'
        ? left - right
        : collator.compare(left, right))
    )
  })
}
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
