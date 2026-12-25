from rest_framework.permissions import BasePermission, SAFE_METHODS


def est_admin(user):
    return getattr(getattr(user, 'profile', None), 'role', None) == 'admin'


class IsAdminOrReadOnly(BasePermission):
    """Lecture pour tout utilisateur authentifié, écriture réservée au rôle admin."""

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.method in SAFE_METHODS:
            return True
        return est_admin(request.user)
