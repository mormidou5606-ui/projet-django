from rest_framework import serializers, viewsets

from apps.accounts.permissions import IsAdminOrReadOnly

from .models import RescueTeam
from .serializers import RescueTeamSerializer


class RescueTeamViewSet(viewsets.ModelViewSet):
    queryset = RescueTeam.objects.prefetch_related('members').all()
    serializer_class = RescueTeamSerializer
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        qs = super().get_queryset()
        for param in ('status', 'type'):
            value = self.request.query_params.get(param)
            if value:
                # Refuse les caractères que PostgreSQL ne sait pas stocker.
                value = serializers.CharField(label=param).run_validation(value)
                qs = qs.filter(**{param: value})
        return qs
