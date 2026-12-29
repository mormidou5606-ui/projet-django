from django.apps import AppConfig


class TeamsConfig(AppConfig):
    """Ancien nom de l'application `structures` : ne contient plus que ses migrations.

    À conserver : ces migrations ont créé les tables et d'autres en dépendent.
    """

    name = "apps.historique.teams"
