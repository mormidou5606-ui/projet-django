"""Libère le modèle Agent, qui part lui aussi vers l'application structures."""

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('structures', '0001_initial'),
        ('teams', '0009_vers_territoire'),
    ]

    operations = [
        # La colonne reste en place : seul l'état de Django change.
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.RemoveField(model_name='rescueteam', name='responsable'),
            ],
        ),
    ]
