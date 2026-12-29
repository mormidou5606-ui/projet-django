// Mêmes valeurs que le modèle StructureFA du serveur.
export const teamTypes = [
  ['inspection', 'Inspection Générale'], ['commandement_regional', 'Commandement régional'],
  ['commandement_provincial', 'Commandement provincial / préfectoral'], ['garde_territoriale', 'Garde territoriale'],
  ['unite_intervention', "Unité d'intervention générale"], ['unite_soutien', 'Unité de soutien'],
  ['ecole_formation', 'École / centre de formation'], ['autre', 'Autre'],
].map(([value, label]) => ({ value, label }))

export const teamStatus = [
  ['disponible', 'Disponible'], ['en_mission', 'En mission'], ['indisponible', 'Indisponible'],
  ['a_confirmer', 'À confirmer'],
].map(([value, label]) => ({ value, label }))
