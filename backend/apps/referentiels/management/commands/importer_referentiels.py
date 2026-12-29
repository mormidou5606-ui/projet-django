from django.core.management.base import BaseCommand

from apps.referentiels.services import importer_referentiels


class Command(BaseCommand):
    help = "Charge les types de mission et de véhicule, les fonctions, les grades et le catalogue."

    def handle(self, *args, **options):
        self.stdout.write(f"{importer_referentiels()} entrée(s) ajoutée(s).")
