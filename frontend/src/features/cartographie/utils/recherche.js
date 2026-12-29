// Texte comparable : sans accents ni majuscules.
export const normalize = (s) =>
  s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim()
