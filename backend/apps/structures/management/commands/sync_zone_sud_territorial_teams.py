from django.core.management.base import BaseCommand, CommandError

from apps.structures.services import SynchronisationImpossible, synchroniser_zone_sud


class Command(BaseCommand):
    help = 'Ajoute les entrées territoriales manquantes de la Zone Sud sans données opérationnelles supposées.'

    def handle(self, *args, **options):
        try:
            created, renamed = synchroniser_zone_sud()
        except SynchronisationImpossible as error:
            raise CommandError(str(error)) from error
        self.stdout.write(
            self.style.SUCCESS(f'{created} équipe(s) créée(s); {renamed} nom(s) normalisé(s).')
        )
