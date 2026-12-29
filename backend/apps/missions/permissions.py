"""Droits par habilitation et périmètre (RG-19, RG-29, RG-30 ; phase 1, § 5 ; MLD § 10)."""

from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from apps.accounts.models import Habilitation
from apps.accounts.models import RoleApplicatif as Role
from apps.accounts.permissions import est_admin
from apps.missions.models import Mission
from apps.missions.models.mission import Confidentialite, Fondement
from apps.structures.models import StructureFA

# Actions décidées par l'échelon de validation (RG-19, RG-23).
DECISIONS = {"valider", "refuser", "cloturer", "annuler", "regulariser", "revue"}
SAISIE = {"creer", "modifier", "rediger"}
CONDUITE = SAISIE | {"affecter", "soumettre", "demarrer", "suspendre", "reprendre", "soumettre_cr"}
# interne : personnel, pièces et compte rendu. sensible : autorisation et ministre.
LECTURE = {"interne", "sensible"}
# Un fichier exporté échappe au contrôle d'accès : réservé aux échelons de commandement.
EXPORT = {"exporter"}

DROITS = {
    Role.INSPECTION: DECISIONS | LECTURE | EXPORT | {"supprimer"},
    Role.CMD_REGIONAL: DECISIONS | LECTURE | EXPORT | {"supprimer"},
    Role.CMD_PROVINCIAL: CONDUITE | DECISIONS | LECTURE | EXPORT | {"supprimer"},
    Role.CHEF_UNITE: CONDUITE | {"interne"},
    Role.OPERATEUR: SAISIE | {"interne"},
    Role.LECTEUR: set(),
}
TOUS = CONDUITE | DECISIONS | LECTURE | EXPORT | {"supprimer"}


def competent(role, droit, fondement):
    """Échelon compétent : l'inspection pour l'art. 21 al. 1, le commandement pour le reste."""
    if droit not in DECISIONS:
        return True
    if role == Role.INSPECTION:
        return droit == "revue" or fondement == Fondement.INTERVENTION_GENERALE
    return fondement != Fondement.INTERVENTION_GENERALE


class Droits:
    """Droits d'un utilisateur, calculés à chaque requête.

    Le profil `admin` garde tous les droits pendant la transition (phase 1, § 5.2).
    L'habilitation `admin` est technique : elle ne donne aucun droit sur les missions.
    """

    def __init__(self, user):
        self.user = user
        self.total = est_admin(user)
        self.habilitations = []
        if self.total:
            return
        jour = timezone.localdate()
        self.habilitations = list(
            Habilitation.objects.filter(user=user, date_debut__lte=jour)
            .filter(Q(date_fin__isnull=True) | Q(date_fin__gte=jour))
            .exclude(role=Role.ADMIN)
            .select_related("structure")
        )
        enfants = {}
        if self.habilitations:
            for pk, parent in StructureFA.objects.order_by().values_list("pk", "parent_id"):
                enfants.setdefault(parent, []).append(pk)
        for h in self.habilitations:
            h.perimetre, pile = set(), [h.structure_id]
            while pile:
                pk = pile.pop()
                if pk not in h.perimetre:
                    h.perimetre.add(pk)
                    pile.extend(enfants.get(pk, []))

    @staticmethod
    def _ressort(h):
        """Filtre territorial d'un commandement (art. 14 et 15), en lecture seulement."""
        if h.role == Role.CMD_PROVINCIAL and h.structure.province_id:
            return Q(commune__province=h.structure.province_id)
        if h.role == Role.CMD_REGIONAL and h.structure.region_id:
            return Q(commune__province__region=h.structure.region_id)
        return None

    def missions(self, droit=None):
        """Missions lisibles. Une mission restreinte reste dans la chaîne hiérarchique.

        Avec `droit`, seules comptent les habilitations qui le donnent.
        """
        if self.total:
            return Mission.objects.all()
        filtre = Q(pk__in=[])
        normales = Q(confidentialite=Confidentialite.NORMAL)
        for h in self.habilitations:
            if droit and droit not in DROITS[h.role]:
                continue
            hierarchie = Q(structure__in=h.perimetre)
            filtre |= hierarchie & normales if h.role == Role.LECTEUR else hierarchie
            if (ressort := self._ressort(h)) is not None:
                filtre |= ressort & normales
        return Mission.objects.filter(filtre)

    def _couvre(self, h, droit, mission):
        if mission.structure_id in h.perimetre:
            return True
        if droit not in LECTURE or mission.confidentialite != Confidentialite.NORMAL:
            return False
        province = mission.commune.province
        return (
            h.role == Role.CMD_PROVINCIAL and h.structure.province_id == province.pk
        ) or (h.role == Role.CMD_REGIONAL and h.structure.region_id == province.region_id)

    def titre(self, droit, mission):
        """Renvoie (autorisé, habilitation utilisée)."""
        if self.total:
            return True, None
        for h in self.habilitations:
            if (
                droit in DROITS[h.role]
                and competent(h.role, droit, mission.fondement_emploi)
                and self._couvre(h, droit, mission)
            ):
                return True, h
        return False, None

    def peut(self, droit, mission):
        return self.titre(droit, mission)[0]

    def exiger(self, droit, mission):
        autorise, habilitation = self.titre(droit, mission)
        if not autorise:
            raise PermissionDenied("Action non autorisée pour votre rôle ou votre périmètre.")
        return habilitation

    def structures(self, droit):
        """Structures sur lesquelles l'utilisateur détient `droit` ; None = toutes."""
        if self.total:
            return None
        return set().union(*(h.perimetre for h in self.habilitations if droit in DROITS[h.role]))

    def dans_perimetre(self, queryset, droit, champ="structure"):
        structures = self.structures(droit)
        return queryset if structures is None else queryset.filter(**{f"{champ}__in": structures})

    def resume(self):
        """Droits détenus sur au moins une structure, pour l'affichage du frontend."""
        if self.total:
            return sorted(TOUS)
        return sorted(set().union(*(DROITS[h.role] for h in self.habilitations)))
