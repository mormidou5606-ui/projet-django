"""Personnel et parc visibles selon les droits sur les missions."""

from rest_framework import mixins, viewsets
from rest_framework.filters import SearchFilter

from apps.structures.serializers import AgentSerializer, VehiculeSerializer

from ..services import affectations
from .commun import DroitsMixin


class RessourceViewSet(DroitsMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    """Listes en lecture seule. L'écriture se fait dans Django Admin."""

    filter_backends = [SearchFilter]


class AgentViewSet(RessourceViewSet):
    serializer_class = AgentSerializer
    search_fields = ["matricule", "nom", "prenom"]

    def get_queryset(self):
        return affectations.agents_visibles(self.droits).filter(actif=True)


class VehiculeViewSet(RessourceViewSet):
    serializer_class = VehiculeSerializer
    search_fields = ["immatriculation", "marque"]

    def get_queryset(self):
        return affectations.vehicules_visibles(self.droits).filter(actif=True)
