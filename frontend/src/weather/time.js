export const minute = 60000
export function period(ts, ms) {
  if (ts * 1000 > ms) return 'future'
  return (ts + 3600) * 1000 <= ms ? 'past' : 'present'
}
export function fresh(data, times, ms) {
  return (
    !!data &&
    !data.archive &&
    Number.isFinite(data.at) &&
    ms >= data.at &&
    ms - data.at < 45 * minute &&
    times?.[0] * 1000 <= ms &&
    ms < (times.at(-1) + 3600) * 1000
  )
}
export function gridMatches(times, ms) {
  // Both public grids start at UTC midnight two days before the request.
  return times[0] === Math.floor(ms / 86400000) * 86400 - 172800
}
export function calendar(lang, zone) {
  const locale = { fr: 'fr-FR', en: 'en-GB', ar: 'ar-MA' }[lang]
  const fmt = (options) =>
    new Intl.DateTimeFormat(locale, { timeZone: zone, ...options })
  const day = { day: '2-digit', month: '2-digit' },
    hour = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
  const formats = {
    day: fmt(day),
    true: fmt({ ...day, year: 'numeric', ...hour }),
    false: fmt(hour),
    seconds: fmt({ ...hour, second: '2-digit' }),
    full: fmt({
      ...day,
      year: 'numeric',
      ...hour,
      second: '2-digit',
      timeZoneName: 'shortOffset',
    }),
  }
  return (ts, key = true) =>
    formats[key].format(ts * 1000).replace(/[\u200e\u200f]/g, '')
}
export function statusLabel(w, phase) {
  return phase === 'future'
    ? w('Prévision', 'توقع', 'Forecast')
    : phase === 'past'
      ? w('Modèle passé', 'نموذج سابق', 'Past model')
      : w('Estimation horaire', 'تقدير ساعي', 'Hourly estimate')
}

let offset = 0
export function clockMs() {
  return Date.now() + offset
}
export function difference(date, start, end) {
  const time = Date.parse(date)
  if (!Number.isFinite(time) || end < start || end - start > 4000) return null
  // HTTP Date is rounded down to a whole second.
  const skew = time + 500 - (start + end) / 2
  return Math.abs(skew) < 1500 ? 0 : Math.round(skew)
}
export async function calibrate(signal) {
  const start = Date.now()
  try {
    const response = await fetch('/', {
      method: 'HEAD',
      cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
    })
    if (
      !response.ok ||
      signal.aborted ||
      Number(response.headers.get('age')) > 0
    )
      return
    const delta = difference(response.headers.get('date'), start, Date.now())
    if (delta !== null) offset = delta
  } catch {
    /* Device time remains available offline. */
  }
}
