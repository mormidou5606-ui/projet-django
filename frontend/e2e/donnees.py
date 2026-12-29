"""Comptes et ressources fictifs des parcours. Lancé par run.mjs dans une base jetable."""

from django.conf import settings
from django.contrib.auth.models import User

from apps.referentiels.models import ArticleMateriel, Grade, TypeVehicule
from apps.territoire.models import Province
from apps.accounts.models import Habilitation
from apps.structures.models import Agent, Vehicule
from apps.structures.models import StructureFA

if not settings.DATABASES["default"]["NAME"].startswith("e2e_"):
    raise SystemExit("Base refusée : ces données fictives sont réservées à une base e2e_.")

MOT_DE_PASSE = "Fictif-e2e-2026"
province = Province.objects.get(code="09.541")


def structure(nom, type_, niveau, parent=None, **champs):
    return StructureFA.objects.create(name=nom, type=type_, niveau=niveau, parent=parent, **champs)


regional = structure(
    "Région FA fictive", "commandement_regional", "commandement_regional", region=province.region
)
provincial = structure(
    "Province FA fictive", "commandement_provincial", "commandement_provincial", regional,
    province=province,
)  # fmt: skip
unite = structure(
    "Unité A fictive", "unite_intervention", "unite", provincial, latitude=30.41, longitude=-9.58
)
structure("Garde fictive", "garde_territoriale", "unite", provincial)

admin = User.objects.create_user("admin.e2e", password=MOT_DE_PASSE)
admin.profile.role = "admin"
admin.profile.save()
for nom, role, lieu in (
    ("cmd", "cmd_provincial", provincial),
    ("chef", "chef_unite", unite),
    ("op", "operateur", unite),
    ("lect", "lecteur", unite),
    ("rien", None, None),
):
    user = User.objects.create_user(f"{nom}.e2e", password=MOT_DE_PASSE)
    if role:
        Habilitation.objects.create(user=user, role=role, structure=lieu, accorde_par=admin)

grade = Grade.objects.get(code="mokhazni")
for i in range(4):
    Agent.objects.create(
        matricule=f"FICTIF-{i}", nom=f"Nom{i}", prenom="Agent", grade=grade, structure=unite
    )
ambulance = TypeVehicule.objects.get(code="ambulance")
Vehicule.objects.create(immatriculation="FICTIF-V1", type=ambulance, structure=unite)
Vehicule.objects.create(
    immatriculation="FICTIF-V2", type=ambulance, structure=unite, etat="maintenance"
)
ArticleMateriel.objects.filter(designation="Radios portatives").update(stock_total=10)
