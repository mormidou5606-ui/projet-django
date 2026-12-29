from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

from apps.missions.services.demo import creer_demo


class Command(BaseCommand):
    help = "Crée des unités et des missions fictives, uniquement avec DATA_ORIGIN=demo."

    def add_arguments(self, parser):
        parser.add_argument("utilisateur", help="Compte administrateur auteur des missions.")

    def handle(self, *args, **options):
        user = User.objects.filter(username=options["utilisateur"]).first()
        if user is None:
            raise CommandError("Utilisateur introuvable.")
        try:
            crees = creer_demo(user)
        except ValidationError as error:
            raise CommandError(" ".join(error.messages)) from error
        self.stdout.write(f"{crees} mission(s) fictive(s) créée(s).")
