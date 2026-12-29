"""Groupes de mission (GM) : les éléments déjà posés sont répartis, sans être modifiés."""

import django.db.models.deletion
from django.db import migrations, models

from apps.cartographie.groupes import former


def repartir(apps, schema_editor):
    Element = apps.get_model("cartographie", "ElementCarte")
    Groupe = apps.get_model("cartographie", "GroupeMission")
    missions = Element.objects.order_by("mission_id").values_list("mission_id", flat=True).distinct()
    for mission in list(missions):
        for elements in former(Element.objects.filter(mission_id=mission).order_by("pk")):
            groupe = Groupe.objects.create(mission_id=mission)
            Element.objects.filter(pk__in=[e.pk for e in elements]).update(groupe=groupe)


class Migration(migrations.Migration):

    dependencies = [
        ("cartographie", "0001_initial"),
        ("missions", "0010_vers_structures_et_comptes"),
    ]

    operations = [
        migrations.CreateModel(
            name="GroupeMission",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("mission", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="groupes", to="missions.mission")),
            ],
            options={
                "verbose_name": "groupe de mission (GM)",
                "verbose_name_plural": "groupes de mission (GM)",
                "ordering": ["id"],
            },
        ),
        migrations.AddField(
            model_name="elementcarte",
            name="groupe",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="elements", to="cartographie.groupemission", verbose_name="groupe de mission (GM)"),
        ),
        migrations.RunPython(repartir, migrations.RunPython.noop),
    ]
