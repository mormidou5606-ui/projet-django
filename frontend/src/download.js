import api from './api.js'
import { toError } from './apiErrors.js'

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Fichier protégé : la requête porte le jeton, ce qu'un simple lien ne ferait pas.
export async function fetchBlob(path, params) {
  try {
    return (await api.get(path, { params, responseType: 'blob', paramsSerializer: { indexes: null } })).data
  } catch (error) {
    // Avec responseType « blob », le message d'erreur JSON arrive lui aussi en binaire.
    const data = error.response?.data
    if (data instanceof Blob) {
      try {
        error.response.data = JSON.parse(await data.text())
      } catch {
        error.response.data = null
      }
    }
    throw toError(error)
  }
}

export const download = async (path, params, filename) => saveBlob(await fetchBlob(path, params), filename)
