import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    """Un élément 3D appartient à une mission. La table, créée juste avant (0003), est vide."""

    dependencies = [
        ("maps", "0003_elements_carte"),
        ("missions", "0002_recherche_sans_accents"),
    ]

    operations = [
        migrations.AddField(
            model_name="elementcarte",
            name="mission",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="elements",
                to="missions.mission",
            ),
        ),
    ]
