// Horodatage local « AAAA-MM-JJTHH:MM » (pas d'UTC : évite le décalage d'une heure).
// Même format que les champs <input type="datetime-local">.
export const pad = (n) => String(n).padStart(2, '0')
export const localStamp = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
export const shift = (date, days) => {
  const d = new Date(date + 'T08:00')
  d.setDate(d.getDate() + days)
  return localStamp(d)
}
