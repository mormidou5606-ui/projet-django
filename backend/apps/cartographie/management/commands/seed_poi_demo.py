from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

from apps.cartographie import services


class Command(BaseCommand):
    help = "Crée des POI fictifs, uniquement avec DATA_ORIGIN=demo."

    def handle(self, *args, **options):
        try:
            crees = services.creer_demo()
        except ValidationError as error:
            raise CommandError(" ".join(error.messages)) from error
        self.stdout.write(f"{crees} POI fictif(s) créé(s).")
