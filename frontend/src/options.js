export const fireStatus = [
  ['signale', 'Signalé'], ['en_cours', 'En cours'], ['maitrise', 'Maîtrisé'], ['eteint', 'Éteint'],
].map(([value, label]) => ({ value, label }))

export const severity = [
  ['faible', 'Faible'], ['modere', 'Modéré'], ['eleve', 'Élevé'], ['critique', 'Critique'],
].map(([value, label]) => ({ value, label }))

export const catastropheTypes = [
  ['inondation', 'Inondation'], ['seisme', 'Séisme'], ['cyclone', 'Cyclone / Ouragan'],
  ['glissement', 'Glissement de terrain'],['canicule','Vague de chaleur'],['meteo','Phénomène météorologique important'], ['secheresse', 'Sécheresse / Canicule'], ['autre', 'Autre'],
].map(([value, label]) => ({ value, label }))

export const catastropheStatus = [
  ['active', 'Active'], ['en_cours', 'En cours de traitement'], ['resolue', 'Résolue'],
].map(([value, label]) => ({ value, label }))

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

export const interventionStatus = [
  ['planifiee', 'Planifiée'], ['en_cours', 'En cours'], ['terminee', 'Terminée'], ['annulee', 'Annulée'],
].map(([value, label]) => ({ value, label }))

export const priority = [
  ['basse', 'Basse'], ['normale', 'Normale'], ['haute', 'Haute'], ['urgente', 'Urgente'],
].map(([value, label]) => ({ value, label }))

export const missionTypes = [
  ['maintien_ordre', "Maintien de l'ordre et de la sécurité publics"],
  ['appui_autorites', 'Appui aux autorités administratives'],
  ['assistance_populations', 'Assistance aux populations (sinistres / catastrophes)'],
  ['autre', 'Autre'],
].map(([value, label]) => ({ value, label }))

export const alertLevels = [
  ['info', 'Information'], ['avertissement', 'Avertissement'], ['critique', 'Critique'],
].map(([value, label]) => ({ value, label }))

export const alertTypes = [
  ['incendie', 'Incendie'], ['catastrophe', 'Catastrophe naturelle'], ['intervention', 'Intervention'], ['autre', 'Autre'],
].map(([value, label]) => ({ value, label }))

import { moroccanPlaces } from './places.js'

export const moroccanCities = [
  ...Array.from(new Set(moroccanPlaces.map((place) => place.name))).sort((a, b) =>
    a.normalize('NFD').replace(/[\u0300-\u036f]/g, '').localeCompare(
      b.normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
      'fr',
      { sensitivity: 'base' }
    )
  ),
]

export const moroccanCitiesGeo = Object.fromEntries(
  moroccanPlaces.map((place) => [place.name, [place.lat, place.lng]])
)

export const roles = [
  ['admin', 'Administrateur'], ['user', 'Utilisateur'],
].map(([value, label]) => ({ value, label }))
