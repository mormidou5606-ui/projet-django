from .connexion import (
    LIMITES,
    ConnexionSerializer,
    DeconnexionSerializer,
    RenouvellementSerializer,
    adresse_ip,
)
from .models import AuditEntry
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
    TokenBlacklistView,
)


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


class AuditMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if request.path.startswith("/api/"):
            response["Cache-Control"] = "private, no-store"
            # Une vue peut préciser l'action, ou demander à journaliser une lecture sensible.
            precision = getattr(request, "audit", {})
            refus = response.status_code == 403
            if (
                (
                    refus
                    or (request.method in {"POST", "PATCH", "PUT", "DELETE"} or precision)
                    and 200 <= response.status_code < 300
                )
                and request.user.is_authenticated
                and not request.path.startswith("/api/auth/")
                and not request.path.endswith(("/ask/", "/search/", "/draft/", "/overview/"))
            ):
                AuditEntry.objects.create(
                    actor_id=request.user.pk,
                    method=request.method,
                    route=request.resolver_match.view_name,
                    target=request.resolver_match.kwargs.get("pk")
                    or (getattr(response, "data", None) or {}).get("id"),
                    adresse_ip=adresse_ip(request),
                    **({"resultat": "refus"} if refus else precision),
                )
        return response
