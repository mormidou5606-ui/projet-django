// Droits du module « Gestion des missions ».
// Le serveur décide : `rights` vient de la fiche (droits sur cette mission) ou des
// référentiels (droits détenus sur au moins une structure). Masquer un bouton n'est
// qu'un confort d'usage : l'API refuse de toute façon une action non autorisée.
const RIGHTS = {
  create: 'creer',
  edit: 'modifier',
  delete: 'supprimer',
  assign: 'affecter',
  export: 'exporter',
  report_write: 'rediger',
  report_submit: 'soumettre_cr',
  report_review: 'revue',
}

export const can = (rights, right) => Boolean(rights?.includes(RIGHTS[right]))
