from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.structures.services import (
    SynchronisationImpossible,
    structurer_zone_sud,
    synchroniser_zone_sud,
)


class Command(BaseCommand):
    help = (
        "Crée la chaîne région, province et garde territoriale de la Zone Sud, "
        "sans modifier les champs déjà remplis."
    )

    @transaction.atomic
    def handle(self, *args, **options):
        try:
            provinciaux, _ = synchroniser_zone_sud()
            autres, completes = structurer_zone_sud()
        except SynchronisationImpossible as error:
            raise CommandError(str(error)) from error
        self.stdout.write(self.style.SUCCESS(
            f'{provinciaux + autres} structure(s) créée(s); '
            f'{completes} commandement(s) rattaché(s).'
        ))
