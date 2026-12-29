from django.core.management.base import BaseCommand

from apps.missions.services import importer_territoire
from apps.missions.services.territoire import importer_contours


class Command(BaseCommand):
    help = "Charge le découpage administratif du frontend et les contours des communes."

    def handle(self, *args, **options):
        regions, provinces, communes = importer_territoire()
        self.stdout.write(
            f"Ajouts : {regions} région(s), {provinces} province(s), {communes} commune(s)."
        )
        contours, absents = importer_contours()
        for commune in absents:
            self.stderr.write(f"{commune} : commune absente du référentiel")
        self.stdout.write(f"Contours : {contours} ajouté(s).")
