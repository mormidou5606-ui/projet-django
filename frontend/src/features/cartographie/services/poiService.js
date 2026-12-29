// Sites des Forces Auxiliaires : appels à /api/maps/. Seul un administrateur écrit.
import api, { allPages } from '#shared/api/client.js'
import { toError } from '#shared/api/errors.js'
import { download } from '#shared/api/download.js'

const BASE = '/maps/pois/'
const run = async (promise) => {
  try {
    return (await promise).data
  } catch (error) {
    throw toError(error)
  }
}

export const getPoi = (pk) => run(api.get(`${BASE}${pk}/`))
export const savePoi = (pk, data) => run(pk ? api.patch(`${BASE}${pk}/`, data) : api.post(BASE, data))
export const archivePoi = (pk) => run(api.delete(`${BASE}${pk}/`))
export const restorePoi = (pk) => run(api.post(`${BASE}${pk}/restaurer/`))

export const listRegions = () => run(allPages('/maps/regions/'))
export const listProvinces = (region) => (region ? run(allPages('/maps/provinces/', { params: { region } })) : Promise.resolve([]))
export const listCommunes = (province) => (province ? run(allPages('/maps/communes/', { params: { province } })) : Promise.resolve([]))

// Aperçu puis confirmation : l'empreinte prouve que le fichier est resté le même.
export async function importPois(file, { empreinte = '', confirmer = false, ignorer = false } = {}) {
  const form = new FormData()
  form.append('fichier', file)
  form.append('empreinte', empreinte)
  form.append('confirmer', confirmer)
  form.append('ignorer_invalides', ignorer)
  try {
    return (await api.post(`${BASE}import/`, form)).data
  } catch (error) {
    // Refus pour lignes invalides : la réponse est un rapport complet, pas une simple erreur.
    if (error.response?.data?.lignes) return error.response.data
    throw toError(error)
  }
}

const idOf = async (list, name, kind) => {
  const found = (await list).find((o) => o.nom === name)
  if (!found) throw new Error(`${kind} « ${name} » absente du référentiel.`)
  return found.id
}

// Exporte les sites affichés : les filtres du panneau, traduits en paramètres de l'API.
export async function exportPois({ term, categories, region, province }, archives, format) {
  const params = { sortie: format }
  if (term.trim()) params.search = term.trim()
  if (categories.length) params.categorie = categories
  if (archives) params.archives = 1
  if (region) params.region = await idOf(listRegions(), region, 'Région')
  if (province) params.province = await idOf(run(allPages('/maps/provinces/')), province, 'Province')
  await download(`${BASE}export/`, params, `sites-forces-auxiliaires.${format}`)
}
