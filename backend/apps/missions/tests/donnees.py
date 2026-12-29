"""Jeu de données fictif partagé par les tests."""

from datetime import timedelta

from django.contrib.auth.models import User
from django.utils import timezone

from apps.missions import models as m
from apps.referentiels.models import Fonction, Grade, TypeMission
from apps.structures.models import Agent, StructureFA
from apps.territoire.models import Commune, Province, Region


def creer_base():
    """Crée le minimum pour planifier une mission. Toutes les valeurs sont fictives."""
    d = type("Donnees", (), {})()
    d.auteur = User.objects.create_user("auteur.fictif", password="motdepasse-fictif")
    d.region = Region.objects.create(code="ZZ-01", nom="Région fictive")
    d.province = Province.objects.create(code="ZZ.001", nom="Province fictive", region=d.region)
    d.commune = Commune.objects.create(nom="Commune fictive", province=d.province)
    d.structure = StructureFA.objects.create(
        name="Unité fictive", type="unite_intervention", latitude=31.5, longitude=-7.5
    )
    d.grade = Grade.objects.create(
        code="grade_fictif", libelle="Grade fictif", corps="inspecteur", rang=1
    )
    d.agent = Agent.objects.create(
        matricule="FICTIF-1", nom="Nom", prenom="Prénom", grade=d.grade, structure=d.structure
    )
    d.chef = Fonction.objects.create(code="chef", libelle="Chef de mission", est_chef=True)
    d.membre = Fonction.objects.create(code="membre", libelle="Membre")
    d.type = TypeMission.objects.create(
        code="type_fictif", libelle="Type fictif", libelle_court="Fictif", base_legale="Test"
    )
    return d


def creer_mission(d, numero=1, **champs):
    debut = timezone.now() + timedelta(days=1)
    valeurs = {
        "annee": 2026,
        "numero": numero,
        "intitule": "Mission fictive",
        "type": d.type,
        "objectif": "Objectif fictif de test",
        "autorite_demandeuse": "Autorité fictive",
        "reference_ordre": "OM-TEST/1",
        "commune": d.commune,
        "lieu": "Lieu fictif",
        "debut_prevu": debut,
        "fin_prevue": debut + timedelta(days=2),
        "structure": d.structure,
        "chef_pressenti": "Chef fictif",
        "effectif_prevu": 10,
        "cree_par": d.auteur,
    }
    return m.Mission.objects.create(**{**valeurs, **champs})
