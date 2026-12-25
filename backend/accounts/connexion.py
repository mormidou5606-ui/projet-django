"""Connexion et déconnexion : limitation des tentatives et journal (RG-31)."""

import hashlib
import ipaddress
from math import ceil

from django.contrib.auth.models import User
from django.contrib.auth.signals import user_logged_in, user_logged_out, user_login_failed
from django.dispatch import receiver
from django.http import HttpResponse
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.throttling import BaseThrottle, SimpleRateThrottle
from rest_framework_simplejwt.serializers import (
    TokenBlacklistSerializer,
    TokenObtainPairSerializer,
    TokenRefreshSerializer,
)
from rest_framework_simplejwt.settings import api_settings as jwt
from rest_framework_simplejwt.utils import get_md5_hash_password

from .models import AuditEntry, ResultatAudit

COMPTE_INCONNU = 0


def adresse_ip(request):
    """Adresse du client. X-Forwarded-For n'est lu que derrière un proxy déclaré."""
    try:
        return str(ipaddress.ip_address(BaseThrottle().get_ident(request)))
    except ValueError:
        return None


def journaliser(request, action, acteur, resultat=ResultatAudit.SUCCES):
    AuditEntry.objects.create(
        actor_id=acteur,
        method=request.method,
        route=request.resolver_match.view_name if request.resolver_match else "",
        action=action,
        objet_type="session",
        resultat=resultat,
        adresse_ip=adresse_ip(request),
    )


# --- Limitation ------------------------------------------------------------
class LimiteAdresse(SimpleRateThrottle):
    """Tentatives par adresse, communes à l'API et à Django Admin."""

    scope = "login"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class LimiteCompte(SimpleRateThrottle):
    """Tentatives par compte visé, quelle que soit l'adresse."""

    scope = "login_compte"

    def get_cache_key(self, request, view):
        donnees = getattr(request, "data", None) or request.POST
        nom = donnees.get("username") if hasattr(donnees, "get") else None
        if not isinstance(nom, str) or not nom:
            return None
        empreinte = hashlib.sha256(nom.strip().lower().encode()).hexdigest()
        return self.cache_format % {"scope": self.scope, "ident": empreinte}


LIMITES = [LimiteAdresse, LimiteCompte]


def limiter_connexion_admin(vue):
    """Applique les mêmes limites au formulaire de connexion de Django Admin."""

    def protegee(request, *args, **kwargs):
        if request.method == "POST":
            for limite in (classe() for classe in LIMITES):
                if not limite.allow_request(request, None):
                    reponse = HttpResponse(
                        "Trop de tentatives. Réessayez plus tard.", status=429,
                        content_type="text/plain; charset=utf-8",
                    )
                    reponse["Retry-After"] = ceil(limite.wait() or 60)
                    return reponse
        return vue(request, *args, **kwargs)

    return protegee


# --- Jetons ----------------------------------------------------------------
class ConnexionSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        donnees = super().validate(attrs)
        journaliser(self.context["request"]._request, "connexion", self.user.pk)
        return donnees


class RenouvellementSerializer(TokenRefreshSerializer):
    """Refuse un jeton émis avant un changement de mot de passe."""

    def validate(self, attrs):
        jeton = self.token_class(attrs["refresh"])
        user = User.objects.filter(pk=jeton.get(jwt.USER_ID_CLAIM)).first()
        if user is None or jeton.get(jwt.REVOKE_TOKEN_CLAIM) != get_md5_hash_password(user.password):
            raise AuthenticationFailed("Session expirée. Reconnectez-vous.", "session_expiree")
        return super().validate(attrs)


class DeconnexionSerializer(TokenBlacklistSerializer):
    def validate(self, attrs):
        acteur = self.token_class(attrs["refresh"]).get(jwt.USER_ID_CLAIM)
        donnees = super().validate(attrs)
        journaliser(self.context["request"]._request, "deconnexion", acteur)
        return donnees


# --- Journal ---------------------------------------------------------------
@receiver(user_login_failed)
def _echec(sender, credentials, request=None, **kwargs):
    """Le nom saisi n'est pas conservé : il peut contenir un mot de passe."""
    if request is None:
        return
    nom = credentials.get("username") or ""
    compte = User.objects.filter(username=nom).values_list("pk", flat=True).first()
    request = getattr(request, "_request", request)
    journaliser(request, "connexion", compte or COMPTE_INCONNU, ResultatAudit.REFUS)


@receiver(user_logged_in)
def _connexion_admin(sender, request, user, **kwargs):
    if request is not None and request.resolver_match:
        journaliser(request, "connexion", user.pk)


@receiver(user_logged_out)
def _deconnexion_admin(sender, request, user, **kwargs):
    if user is not None and request is not None and request.resolver_match:
        journaliser(request, "deconnexion", user.pk)
