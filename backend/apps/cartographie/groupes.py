"""Groupes de mission (GM) : éléments de la carte réunis automatiquement selon leur proximité."""

from collections import Counter
from math import cos, hypot, radians

# Mètres. Les agents d'une même forme de la palette sont à moins de 9 m les uns des autres.
DISTANCE_GROUPE = 12
METRES_PAR_DEGRE = 111195


def identifiant(numero):
    return f"GM-{numero:02d}"


def _distance(a, b):
    a, b = a.position, b.position
    return METRES_PAR_DEGRE * hypot((a.x - b.x) * cos(radians(a.y)), a.y - b.y)


def former(elements):
    """Réunit de proche en proche les éléments voisins. Un élément isolé rejoint le groupe
    le plus proche ; si tous sont isolés, ils forment un seul groupe."""
    reste, paquets = list(elements), []
    while reste:
        paquet = [reste.pop(0)]
        for element in paquet:  # la liste grandit pendant le parcours
            voisins = [e for e in reste if _distance(element, e) <= DISTANCE_GROUPE]
            reste = [e for e in reste if not any(e is v for v in voisins)]
            paquet += voisins
        paquets.append(paquet)
    groupes = [p for p in paquets if len(p) > 1]
    isoles = [p[0] for p in paquets if len(p) == 1]
    if not groupes:
        return [isoles] if isoles else []
    # Calculé avant tout ajout : le résultat ne dépend pas de l'ordre des éléments isolés.
    cibles = [min(groupes, key=lambda g: min(_distance(e, x) for x in g)) for e in isoles]
    for element, groupe in zip(isoles, cibles, strict=True):
        groupe.append(element)
    return groupes


def attribuer(mission, anciens, nouveaux, cle, modele):
    """Rattache les nouveaux éléments, non enregistrés, à un groupe. Un groupe garde son
    identifiant tant qu'une partie de ses éléments n'a pas changé."""
    precedent = {cle(e): e.groupe_id for e in anciens if e.groupe_id}
    groupes = former(nouveaux)
    communs = [
        (nombre, -rang, numero)
        for rang, groupe in enumerate(groupes)
        for numero, nombre in Counter(
            precedent[cle(e)] for e in groupe if cle(e) in precedent
        ).items()
    ]
    numeros = {}
    for _, rang, numero in sorted(communs, reverse=True):
        if -rang not in numeros and numero not in numeros.values():
            numeros[-rang] = numero
    for rang, groupe in enumerate(groupes):
        numero = numeros.get(rang) or modele.objects.create(mission=mission).pk
        for element in groupe:
            element.groupe_id = numero


def resumer(elements, vehicules):
    """Composition de chaque groupe, sans donnée personnelle : des nombres seulement."""
    groupes = {}
    for e in elements:
        if e.groupe_id:
            groupe = groupes.setdefault(e.groupe_id, {"personnel": 0, "vehicles": 0})
            groupe["vehicles" if e.modele in vehicules else "personnel"] += 1
    return [{"id": identifiant(n), **groupes[n]} for n in sorted(groupes)]
