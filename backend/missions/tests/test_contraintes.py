"""Chaque contrainte CHECK et UNIQUE des modèles est refusée par PostgreSQL. Données fictives."""

from django.contrib.gis.geos import Point
from django.db import connection
from django.db.models import QuerySet
from django.utils import timezone

from accounts.models import AuditEntry
from maps.models import ElementCarte, PointInteret
from missions import models as m

from .test_modeles import ModeleTestCase


class ContraintesTests(ModeleTestCase):
    def modifier(self, contrainte, objet, **champs):
        # QuerySet direct : les tables en ajout seul refusent déjà la modification côté Django.
        lignes = QuerySet(type(objet)).filter(pk=objet.pk)
        self.refuse(contrainte, lambda: lignes.update(**champs))

    def test_valeurs_hors_liste(self):
        mission, auteur = self.mission(), self.d.auteur
        cr = m.CompteRendu.objects.create(mission=mission)
        transition = m.Transition.objects.create(
            mission=mission,
            action="soumettre",
            statut_depart="planifiee",
            statut_arrivee="en_attente_validation",
            acteur=auteur,
        )
        document = m.Document.objects.create(
            mission=mission,
            nature="piece_mission",
            fichier="missions/fictif.pdf",
            nom_original="fictif.pdf",
            type_mime="application/pdf",
            taille=10,
            empreinte_sha256="0" * 64,
            depose_par=auteur,
        )
        incident = m.Incident.objects.create(
            compte_rendu=cr, survenu_le=timezone.now(), niveau="faible", description="Fictif"
        )
        evenement = m.EvenementMission.objects.create(
            mission=mission, type="creation", acteur=auteur, detail="Fictif"
        )
        audit = AuditEntry.objects.create(actor_id=auteur.pk, action="lecture", target="1")
        element = ElementCarte.objects.create(
            mission=mission, modele="agent", position=Point(-9.5, 30.4)
        )
        poi = PointInteret.objects.create(nom="Fictif", categorie="social", source="Test")
        for objet, contrainte, champs in (
            (transition, "transition_action_ck", {"action": "zz"}),
            (transition, "transition_depart_ck", {"statut_depart": "zz"}),
            (transition, "transition_arrivee_ck", {"statut_arrivee": "zz"}),
            (
                cr,
                "compterendu_statut_ck",
                {
                    "statut": "zz",
                    "objectifs": "atteints",
                    "fin_effective": timezone.now(),
                    "soumis_le": timezone.now(),
                    "soumis_par": auteur,
                },
            ),
            (cr, "compterendu_objectifs_ck", {"objectifs": "zz"}),
            (incident, "incident_niveau_ck", {"niveau": "zz"}),
            (document, "document_nature_ck", {"nature": "zz"}),
            (evenement, "evenement_type_ck", {"type": "zz"}),
            (audit, "audit_resultat_ck", {"resultat": "zz"}),
            (element, "element_modele_ck", {"modele": "char"}),
            (element, "element_orientation_ck", {"orientation": 360}),
            (poi, "poi_categorie_ck", {"categorie": "zz"}),
            (poi, "poi_statut_ck", {"statut": "zz"}),
            (poi, "poi_nom_ck", {"nom": "  "}),
            (poi, "poi_source_ck", {"source": " "}),
            (poi, "poi_verification_ck", {"statut": "verifie"}),
        ):
            with self.subTest(contrainte):
                self.modifier(contrainte, objet, **champs)

    def test_doublons_et_quantites(self):
        d, mission = self.d, self.mission()
        article = m.ArticleMateriel.objects.create(designation="Article fictif", categorie="Test")
        type_vehicule = m.TypeVehicule.objects.create(code="t", libelle="t")
        vehicule = m.Vehicule.objects.create(
            immatriculation="FICTIF-9", type=type_vehicule, structure=d.structure
        )
        self.modifier("article_stock_ck", article, stock_total=-1)
        for modele, contrainte, champs in (
            (m.BesoinVehicule, "besoin_vehicule_uk", {"type": type_vehicule, "quantite": 1}),
            (m.BesoinMateriel, "besoin_materiel_uk", {"article": article}),
            (
                m.AffectationVehicule,
                "affectation_vehicule_uk",
                {"vehicule": vehicule, "affecte_par": d.auteur},
            ),
        ):
            with self.subTest(contrainte):
                modele.objects.create(mission=mission, **champs)
                self.refuse(contrainte, modele.objects.create, mission=mission, **champs)
        allocation = m.AllocationMateriel.objects.create(
            mission=mission, article=article, affecte_par=d.auteur
        )
        for champ in ("quantite_prevue", "quantite_affectee"):
            self.modifier("allocation_quantites_ck", allocation, **{champ: -1})
        site = {
            "nom": "Site fictif",
            "commune": d.commune,
            "nature": "etablissement_public",
            "reference_convention": "CONV-FICTIVE",
        }
        m.SiteProtege.objects.create(**site)
        self.refuse("site_nom_commune_uk", m.SiteProtege.objects.create, **site)

    def test_index_spatiaux(self):
        """Sans index GiST, chaque recherche par zone lirait toute la table."""
        with connection.cursor() as c:
            c.execute("SELECT tablename FROM pg_indexes WHERE indexdef LIKE '%USING gist%'")
            tables = {t for (t,) in c.fetchall()}
        for modele in (m.Mission, m.Commune, m.SiteProtege, ElementCarte, PointInteret):
            self.assertIn(modele._meta.db_table, tables)
