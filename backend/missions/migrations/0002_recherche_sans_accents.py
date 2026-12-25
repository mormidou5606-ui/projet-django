"""Extension PostgreSQL `unaccent` : la recherche ignore les accents. Aucune donnée n'est modifiée."""

from django.contrib.postgres.operations import UnaccentExtension
from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [("missions", "0001_initial")]

    operations = [UnaccentExtension()]
