from django.contrib.auth.models import User
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.views import TokenBlacklistView, TokenObtainPairView, TokenRefreshView

from apps.accounts.permissions import IsAdminOrReadOnly, est_admin
from common.exceptions import Conflit

from .connexion import LIMITES, ConnexionSerializer, DeconnexionSerializer, RenouvellementSerializer
from .serializers import UserCreateSerializer, UserSerializer


class Login(TokenObtainPairView):
    serializer_class = ConnexionSerializer
    throttle_classes = LIMITES


class Refresh(TokenRefreshView):
    serializer_class = RenouvellementSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "refresh"


class Logout(TokenBlacklistView):
    serializer_class = DeconnexionSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "refresh"


class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.select_related('profile').all().order_by('username')
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        """Un compte ordinaire ne voit que lui-même. Un autre compte répond 404."""
        utilisateurs = super().get_queryset()
        if est_admin(self.request.user):
            return utilisateurs
        return utilisateurs.filter(pk=self.request.user.pk)

    def get_serializer_class(self):
        if self.action == 'create':
            return UserCreateSerializer
        return UserSerializer

    def _proteger_superutilisateur(self, user):
        if user.is_superuser and not self.request.user.is_superuser:
            raise PermissionDenied("Seul un superutilisateur peut modifier ce compte.")

    def perform_update(self, serializer):
        user, champs = serializer.instance, serializer.validated_data
        self._proteger_superutilisateur(user)
        if user == self.request.user:
            if champs.get('is_active') is False:
                raise ValidationError({'is_active': ["Vous ne pouvez pas désactiver votre compte."]})
            if champs.get('role', 'admin') != 'admin':
                raise ValidationError({'role': ["Vous ne pouvez pas retirer votre propre rôle."]})
        serializer.save()

    def perform_destroy(self, instance):
        self._proteger_superutilisateur(instance)
        if instance == self.request.user:
            raise Conflit("Vous ne pouvez pas supprimer votre propre compte.")
        instance.delete()

    @action(detail=False, methods=['get'])
    def me(self, request):
        return Response(UserSerializer(request.user).data)
