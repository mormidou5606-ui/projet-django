"""Export d'une liste déjà filtrée, limité en taille et journalisé."""

import json

from rest_framework.exceptions import ValidationError

from .tableur import reponse_csv, reponse_fichier, reponse_xlsx

EXPORT_MAX = 20_000


def exporter(request, objet, queryset, entetes, lignes, geojson=None):
    """`sortie` choisit le format. `queryset` porte déjà les filtres et les droits."""
    sortie = request.query_params.get("sortie", "csv")
    formats = ["csv", "xlsx"] + (["geojson"] if geojson else [])
    if sortie not in formats:
        raise ValidationError({"sortie": [f"Formats possibles : {', '.join(formats)}."]})
    objets = list(queryset[: EXPORT_MAX + 1])
    if len(objets) > EXPORT_MAX:
        raise ValidationError({"sortie": [f"Plus de {EXPORT_MAX} lignes : affiner les filtres."]})
    request._request.audit = {
        "action": "export",
        "objet_type": objet,
        "details": {"lignes": len(objets), "filtres": request.query_params.dict()},
    }
    nom = f"export-{objet}"
    if sortie == "geojson":
        contenu = json.dumps(geojson(objets), ensure_ascii=False, default=str)
        return reponse_fichier(contenu, "application/geo+json", f"{nom}.geojson")
    ecrire = reponse_csv if sortie == "csv" else reponse_xlsx
    return ecrire(nom, entetes, lignes(objets))
