// Traduit une erreur de l'API en Error affichable.
// message : texte pour l'utilisateur ; fields : { champ: message } ; status : code HTTP.
const GENERAL = new Set(['detail', 'non_field_errors', 'version'])

function firstText(value) {
  if (Array.isArray(value)) return value.map(firstText).find(Boolean) || ''
  if (value && typeof value === 'object') return firstText(Object.values(value))
  return value == null ? '' : String(value)
}

const make = (message, status, fields = {}) => Object.assign(new Error(message), { status, fields })

export function toError(error) {
  const response = error?.response
  if (!response) {
    if (error?.isAxiosError) return make('Serveur injoignable. Vérifiez votre connexion, puis réessayez.')
    return error instanceof Error ? error : make('Une erreur est survenue.')
  }
  const { status, data, headers } = response
  if (status === 429) {
    const wait = Number(headers?.['retry-after'])
    return make(`Trop de demandes. Réessayez ${wait ? `dans ${wait} s` : 'dans un instant'}.`, status)
  }
  if (status >= 500) return make('Erreur du serveur. Réessayez plus tard.', status)
  if (status === 401) return make('Session expirée. Reconnectez-vous.', status)
  const body = data?.errors ?? data
  const general = [],
    fields = {}
  if (body && typeof body === 'object')
    for (const [key, value] of Object.entries(body)) {
      const text = firstText(value)
      if (!text) continue
      if (GENERAL.has(key)) general.push(text)
      else fields[key] = text
    }
  const message = [...general, ...Object.values(fields)].join(' ')
  return make(message || `Demande refusée (code ${status}).`, status, fields)
}
