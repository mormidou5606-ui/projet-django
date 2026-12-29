// Page ouverte après la connexion, choisie dans les paramètres.
export const startPages = {
  '/globe': 'globe',
  '/equipes': 'equipes',
  '/utilisateurs': 'utilisateurs',
}
export const startPage = (path) =>
  Object.hasOwn(startPages, path) ? path : '/'
