import json
from pathlib import Path

from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

from apps.cartographie import services


class Command(BaseCommand):
    help = "Ajoute les POI d'un GeoJSON sourcé, sans modifier les POI déjà présents."

    def add_arguments(self, parser):
        parser.add_argument("fichier", type=Path)

    def handle(self, *args, **options):
        if services.en_demonstration():
            raise CommandError("Base de démonstration : utiliser seed_poi_demo.")
        try:
            donnees = json.loads(options["fichier"].read_text(encoding="utf-8"))
            crees, ignores, avertissements = services.importer_geojson(donnees)
        except (OSError, ValueError, KeyError, TypeError) as error:
            raise CommandError(f"Fichier GeoJSON illisible : {error!r}") from error
        except ValidationError as error:
            raise CommandError(f"Import annulé. {' '.join(error.messages)}") from error
        for ligne in avertissements:
            self.stderr.write(ligne)
        self.stdout.write(f"{crees} POI ajouté(s), {ignores} déjà présent(s).")
