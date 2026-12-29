"""Lecture des requêtes HTTP."""

import ipaddress

from rest_framework.throttling import BaseThrottle


def adresse_ip(request):
    """Adresse du client. X-Forwarded-For n'est lu que derrière un proxy déclaré."""
    try:
        return str(ipaddress.ip_address(BaseThrottle().get_ident(request)))
    except ValueError:
        return None
