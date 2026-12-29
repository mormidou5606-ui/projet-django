"""Retrait des sites protégés : aucune mission n'en désigne plus."""

from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [("missions", "0007_modele_hommes_de_rang")]

    operations = [
        migrations.RemoveField(model_name="mission", name="site"),
        migrations.RemoveField(model_name="typemission", name="exige_site"),
        migrations.DeleteModel(name="SiteProtege"),
    ]
