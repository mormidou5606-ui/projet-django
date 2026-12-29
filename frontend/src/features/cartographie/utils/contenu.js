import { FORMES } from './formes.js'

// Contenu de la palette, à partir des listes de l'API. Chaque entrée plaçable décrit un élément :
// { cle, nom, modele, grade, vehicule }. Sans `modele`, l'entrée est affichée mais inactive.
export function contenu({ grades = [], vehicleTypes = [], generiques = [] } = {}) {
  const corps = new Map()
  for (const g of grades) {
    if (!corps.has(g.corps)) corps.set(g.corps, [])
    corps.get(g.corps).push({ cle: `grade:${g.code}`, nom: g.libelle, modele: g.modele, grade: g.code, note: g.modele ? '' : 'Modèle 3D manquant', inactif: !g.modele })
  }
  return {
    personnel: [...corps].map(([nom, entrees]) => ({ nom, entrees })),
    formes: FORMES.map((f) => ({ ...f, cle: `forme:${f.cle}` })),
    vehicules: [
      ...generiques.filter((m) => m.categorie === 'vehicule').map((m) => ({ cle: `modele:${m.modele}`, nom: m.libelle, modele: m.modele })),
      // Seulement les types dont un véhicule au moins a été enregistré.
      ...vehicleTypes.filter((t) => t.total > 0).map((t) => ({
        cle: `vehicule:${t.value}`,
        nom: t.label,
        modele: t.modele,
        vehicule: t.value,
        note: [`${t.disponibles} disponible${t.disponibles > 1 ? 's' : ''} sur ${t.total}`, !t.modele && 'modèle 3D manquant'].filter(Boolean).join(' · '),
        inactif: !t.modele || !t.disponibles,
      })),
    ],
  }
}

// Forme prête à poser : un agent du grade choisi à chaque point.
export const enForme = (forme, agent) => ({ ...agent, cle: `${forme.cle}|${agent.cle}`, nom: `${forme.nom} — ${agent.nom}`, points: forme.points, agent: agent.nom })

export function entree(palette, cle) {
  const agents = palette.personnel.flatMap((g) => g.entrees)
  const [forme, personnel] = cle.split('|')
  if (personnel) {
    const [f, a] = [palette.formes.find((e) => e.cle === forme), entree(palette, personnel)]
    return f && a && enForme(f, a)
  }
  return [...agents, ...palette.vehicules].find((e) => e.cle === cle && !e.inactif)
}

const simple = (texte) =>
  texte
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
export const correspond = (nom, recherche) => simple(nom).includes(simple(recherche))
