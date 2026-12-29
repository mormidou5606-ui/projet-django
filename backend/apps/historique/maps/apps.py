from django.apps import AppConfig


class MapsConfig(AppConfig):
    """Ancien nom de l'application `cartographie` : ne contient plus que ses migrations.

    À conserver : ces migrations ont créé les tables et d'autres en dépendent.
    """

    name = "apps.historique.maps"
