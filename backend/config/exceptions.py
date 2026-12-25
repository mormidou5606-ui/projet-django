"""Gestionnaire d'exceptions DRF — réponses d'erreur normalisées."""
import logging

from django.db.models import ProtectedError, RestrictedError
from rest_framework.exceptions import APIException
from rest_framework.views import exception_handler
from rest_framework.response import Response

logger = logging.getLogger(__name__)


class Conflit(APIException):
    """La demande est valide mais incompatible avec l'état actuel des données."""

    status_code = 409
    default_detail = 'Opération impossible dans l’état actuel.'
    default_code = 'conflit'


def custom_exception_handler(exc, context):
    if isinstance(exc, (ProtectedError, RestrictedError)):
        exc = Conflit('Suppression impossible : cet élément est utilisé ailleurs. Désactivez-le.')
    response = exception_handler(exc, context)

    if response is not None:
        # Normalise le format : {detail: ...} ou erreurs de validation par champ
        if isinstance(response.data, dict) and 'detail' not in response.data:
            response.data = {'errors': response.data}
        elif isinstance(response.data, list):
            response.data = {'errors': {'non_field_errors': response.data}}
        logger.warning(
            'API %s %s -> %s',
            context.get('request').method if context.get('request') else '?',
            context.get('request').path if context.get('request') else '?',
            response.status_code,
        )
    else:
        # Erreur non gérée par DRF (500) — log + réponse propre
        logger.error('Erreur interne %s', type(exc).__name__)
        response = Response(
            {'errors': {'detail': 'Erreur interne du serveur'}},
            status=500,
        )

    return response
