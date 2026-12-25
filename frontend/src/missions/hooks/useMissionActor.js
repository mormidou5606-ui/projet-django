import { useAuth } from '../../auth'
import { actorOf } from '../services/missionPermissions'

// Utilisateur courant vu par le module : { name, role }.
// Les contrôles de rôle côté interface ne sont qu'un confort d'usage : la
// sécurité réelle devra être appliquée par le backend.
export function useMissionActor() {
  return actorOf(useAuth().user)
}
