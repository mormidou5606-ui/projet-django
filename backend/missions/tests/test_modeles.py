"""Contraintes du MLD, vérifiées par PostgreSQL. Données fictives uniquement."""

from datetime import timedelta

from django.contrib.admin.sites import site as admin_site
from django.contrib.auth.models import User
from django.contrib.gis.geos import Point
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError
from django.test import TestCase
from django.utils import timezone

from accounts.models import AuditEntry
from config.modeles import AjoutSeulErreur
from missions import models as m
from teams.models import RescueTeam

from .donnees import creer_base, creer_mission


class ModeleTestCase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.d = creer_base()

    def refuse(self, contrainte, action, *args, **kwargs):
        """L'action doit être rejetée par la contrainte nommée, pas par une autre."""
        with self.assertRaises(IntegrityError) as erreur, transaction.atomic():
            action(*args, **kwargs)
        self.assertIn(contrainte, str(erreur.exception))

    def mission(self, numero=1, **champs):
        return creer_mission(self.d, numero, **champs)


class MissionTests(ModeleTestCase):
    def test_reference_et_valeurs_par_defaut(self):
        mission = self.mission(7)
        mission.refresh_from_db()
        self.assertEqual(mission.reference, "FA-2026-007")
        self.assertEqual(
            (mission.statut, mission.priorite, mission.confidentialite, mission.version),
            ("planifiee", "normale", "normal", 1),
        )
        self.assertEqual(self.mission(1234).reference, "FA-2026-1234")

    def test_numero_unique_par_annee(self):
        self.mission(1)
        self.refuse("mission_annee_numero_uk", self.mission, 1, reference="FA-2026-999")
        self.mission(1, annee=2027)

    def test_periode(self):
        debut = timezone.now()
        for fin in (debut, debut - timedelta(hours=1), debut + timedelta(days=366, seconds=1)):
            self.refuse("mission_dates_ck", self.mission, debut_prevu=debut, fin_prevue=fin)
        self.mission(debut_prevu=debut, fin_prevue=debut + timedelta(days=366))

    def test_listes_fermees_et_bornes(self):
        for contrainte, champs in (
            ("mission_effectif_ck", {"effectif_prevu": 0}),
            ("mission_effectif_ck", {"effectif_prevu": 2001}),
            ("mission_numero_ck", {"numero": 0}),
            ("mission_reference_ck", {"reference": "XX-1"}),
            ("mission_priorite_ck", {"priorite": "autre"}),
            ("mission_statut_ck", {"statut": "autre"}),
            ("mission_fondement_ck", {"fondement_emploi": "autre"}),
            ("mission_delegataire_ck", {"delegataire": "autre"}),
            ("mission_confidentialite_ck", {"confidentialite": "autre"}),
        ):
            with self.subTest(champs):
                self.refuse(contrainte, self.mission, **champs)

    def test_intervention_generale_exige_autorisation_et_delegataire(self):
        base = {"fondement_emploi": "intervention_generale"}
        for champs in (
            {},
            {"reference_autorisation": "REF-FICTIVE"},
            {"delegataire": "ministre"},
            {"reference_autorisation": "  ", "delegataire": "ministre"},
        ):
            with self.subTest(champs):
                self.refuse("mission_autorisation_ck", self.mission, **base, **champs)
        self.mission(**base, reference_autorisation="REF-FICTIVE", delegataire="ministre")

    def test_debut_effectif_avant_validation_reserve_a_l_urgence(self):
        maintenant = timezone.now()
        self.refuse("mission_debut_effectif_ck", self.mission, debut_effectif=maintenant)
        self.mission(1, debut_effectif=maintenant, fondement_emploi="urgence_gouverneur")
        self.mission(2, debut_effectif=maintenant, statut="en_cours")

    def test_consultation_unique(self):
        mission = self.mission()
        creer = m.ConsultationMinistre.objects.create
        champs = {
            "mission": mission,
            "consulte_le": timezone.now(),
            "interlocuteur": "Fictif",
            "saisi_par": self.d.auteur,
        }
        self.refuse("consultation_moyen_ck", creer, **champs, moyen="fax")
        creer(**champs, moyen="telephone")
        self.refuse("mission_id", creer, **champs, moyen="message")


class ReferentielTests(ModeleTestCase):
    def test_unicites(self):
        d = self.d
        self.refuse(
            "commune_province_nom_uk",
            m.Commune.objects.create,
            nom=d.commune.nom,
            province=d.province,
        )
        self.refuse(
            "fonction_chef_unique_uk",
            m.Fonction.objects.create,
            code="c2",
            libelle="Second chef",
            est_chef=True,
        )
        m.Fonction.objects.create(code="autre", libelle="Autre membre")

    def test_grade(self):
        creer = m.Grade.objects.create
        self.refuse("grade_corps_ck", creer, code="a", libelle="a", corps="autre", rang=5)
        self.refuse("grade_rang_ck", creer, code="a", libelle="a", corps="assistant", rang=0)

    def test_etablissement_public_exige_une_convention(self):
        creer = m.SiteProtege.objects.create
        champs = {"nom": "Site fictif", "commune": self.d.commune}
        for convention in (None, "", "   "):
            self.refuse(
                "site_convention_ck",
                creer,
                **champs,
                nature="etablissement_public",
                reference_convention=convention,
            )
        self.refuse("site_nature_ck", creer, **champs, nature="autre")
        creer(**champs, nature="administration")

    def test_stock_negatif_refuse(self):
        self.refuse(
            "stock", m.ArticleMateriel.objects.create, designation="a", categorie="b", stock_total=-1
        )


class RessourceTests(ModeleTestCase):
    def test_listes_fermees(self):
        d = self.d
        self.refuse(
            "agent_position_ck", m.Agent.objects.filter(pk=d.agent.pk).update, position="autre"
        )
        self.refuse(
            "vehicule_etat_ck",
            m.Vehicule.objects.create,
            immatriculation="FICTIF",
            structure=d.structure,
            type=m.TypeVehicule.objects.create(code="t", libelle="t"),
            etat="autre",
        )

    def test_un_compte_pour_un_agent(self):
        d = self.d
        champs = {"nom": "N", "prenom": "P", "grade": d.grade, "structure": d.structure}
        compte = User.objects.create_user("compte.fictif")
        m.Agent.objects.create(matricule="F-2", user=compte, **champs)
        self.refuse("user_id", m.Agent.objects.create, matricule="F-3", user=compte, **champs)
        m.Agent.objects.create(matricule="F-4", **champs)

    def test_suppression_du_compte_conserve_l_agent(self):
        compte = User.objects.create_user("compte.fictif")
        m.Agent.objects.filter(pk=self.d.agent.pk).update(user=compte)
        compte.delete()
        self.d.agent.refresh_from_db()
        self.assertIsNone(self.d.agent.user)

    def test_habilitation(self):
        d = self.d
        jour = timezone.localdate()
        champs = {
            "user": d.auteur,
            "role": "operateur",
            "structure": d.structure,
            "accorde_par": d.auteur,
        }
        creer = m.Habilitation.objects.create
        self.refuse("habilitation_role_ck", creer, **{**champs, "role": "autre"})
        self.refuse("habilitation_dates_ck", creer, **champs, date_fin=jour - timedelta(days=1))
        creer(**champs, date_fin=jour)
        creer(**champs)
        self.refuse("habilitation_ouverte_uk", creer, **champs)


class AffectationTests(ModeleTestCase):
    def affecter(self, mission, agent, fonction):
        return m.AffectationAgent.objects.create(
            mission=mission, agent=agent, fonction=fonction, affecte_par=self.d.auteur
        )

    def test_un_seul_chef_par_mission(self):
        d, mission = self.d, self.mission()
        second = m.Agent.objects.create(
            matricule="F-2", nom="N", prenom="P", grade=d.grade, structure=d.structure
        )
        chef = self.affecter(mission, d.agent, d.chef)
        self.assertTrue(chef.est_chef)
        self.refuse("affectation_agent_uk", self.affecter, mission, d.agent, d.membre)
        self.refuse("affectation_chef_unique_uk", self.affecter, mission, second, d.chef)
        self.affecter(self.mission(2), second, d.chef)
        chef.fonction = d.membre
        chef.save(update_fields=["fonction"])
        chef.refresh_from_db()
        self.assertFalse(chef.est_chef)
        self.affecter(mission, second, d.chef)

    def test_besoins_et_allocations(self):
        d, mission = self.d, self.mission()
        article = m.ArticleMateriel.objects.create(designation="Article fictif", categorie="Test")
        type_vehicule = m.TypeVehicule.objects.create(code="t", libelle="t")
        for quantite in (0, 51):
            self.refuse(
                "besoin_vehicule_quantite_ck",
                m.BesoinVehicule.objects.create,
                mission=mission,
                type=type_vehicule,
                quantite=quantite,
            )
        creer = m.AllocationMateriel.objects.create
        champs = {"mission": mission, "article": article, "affecte_par": d.auteur}
        self.refuse("allocation_etat_ck", creer, **champs, etat="autre")
        creer(**champs)
        self.refuse("allocation_materiel_uk", creer, **champs)


class ExecutionTests(ModeleTestCase):
    def transition(self, mission, action, depart, arrivee, motif=None):
        return m.Transition.objects.create(
            mission=mission,
            action=action,
            statut_depart=depart,
            statut_arrivee=arrivee,
            motif=motif,
            acteur=self.d.auteur,
        )

    def test_motif_obligatoire(self):
        mission = self.mission()
        for motif in (None, "", "abcd", "  ab   "):
            with self.subTest(motif=motif):
                self.refuse(
                    "transition_motif_ck",
                    self.transition,
                    mission,
                    "annuler",
                    "planifiee",
                    "annulee",
                    motif,
                )
        self.transition(mission, "annuler", "planifiee", "annulee", "Motif fictif")

    def test_statut_identique_reserve_a_la_regularisation(self):
        mission = self.mission()
        self.refuse(
            "transition_changement_ck", self.transition, mission, "valider", "en_cours", "en_cours"
        )
        self.transition(mission, "regulariser", "en_cours", "en_cours")

    def test_compte_rendu(self):
        d = self.d
        cr = m.CompteRendu.objects.create(mission=self.mission())
        modifier = m.CompteRendu.objects.filter(pk=cr.pk).update
        maintenant = timezone.now()
        soumission = {
            "fin_effective": maintenant,
            "objectifs": "atteints",
            "soumis_par": d.auteur,
            "soumis_le": maintenant,
        }
        revue = {"revu_par": d.auteur, "revu_le": maintenant}
        for champ in soumission:
            incomplet = {k: v for k, v in soumission.items() if k != champ}
            self.refuse("compterendu_soumission_ck", modifier, statut="soumis", **incomplet)
        modifier(statut="soumis", **soumission)
        self.refuse("compterendu_revue_ck", modifier, statut="valide")
        self.refuse("compterendu_motif_ck", modifier, statut="refuse", **revue)
        modifier(statut="refuse", motif_refus="Motif fictif", **revue)

    def test_document(self):
        mission = self.mission()
        cr = m.CompteRendu.objects.create(mission=mission)

        def creer(**champs):
            return m.Document.objects.create(
                **{
                    "mission": mission,
                    "nature": "piece_mission",
                    "fichier": "missions/fictif.pdf",
                    "nom_original": "fictif.pdf",
                    "type_mime": "application/pdf",
                    "taille": 10,
                    "empreinte_sha256": "0" * 64,
                    "depose_par": self.d.auteur,
                    **champs,
                }
            )

        self.refuse("document_mime_ck", creer, type_mime="text/html")
        self.refuse("document_taille_ck", creer, taille=0)
        self.refuse("document_taille_ck", creer, taille=10 * 1024 * 1024 + 1)
        self.refuse("document_compterendu_ck", creer, compte_rendu=cr)
        self.refuse("document_compterendu_ck", creer, nature="piece_compte_rendu")
        creer(nature="piece_compte_rendu", compte_rendu=cr)
        creer(nature="ordre_mission")
        self.refuse("document_ordre_unique_uk", creer, nature="ordre_mission")
        creer()
        creer()

    def test_nom_de_fichier_genere(self):
        from missions.models.execution import chemin_document

        self.assertRegex(chemin_document(None, "../Nom Secret.PDF"), r"^missions/[0-9a-f]{32}\.pdf$")


class HistoriqueTests(ModeleTestCase):
    def test_historique_non_modifiable(self):
        mission = self.mission()
        lignes = [
            m.EvenementMission.objects.create(
                mission=mission, type="creation", detail="Fictif", acteur=self.d.auteur
            ),
            AuditEntry.objects.create(actor_id=1, method="POST", route="test"),
        ]
        for ligne in lignes:
            table = type(ligne).objects
            for action in (ligne.save, ligne.delete, table.all().delete, lambda: table.update(pk=9)):
                with self.subTest(type(ligne).__name__), self.assertRaises(AjoutSeulErreur):
                    action()

    def test_supprimer_une_mission_efface_ses_lignes_mais_pas_les_ressources(self):
        d, mission = self.d, self.mission()
        m.AffectationAgent.objects.create(
            mission=mission, agent=d.agent, fonction=d.chef, affecte_par=d.auteur
        )
        m.EvenementMission.objects.create(
            mission=mission, type="creation", detail="Fictif", acteur=d.auteur
        )
        for ressource in (d.agent, d.structure, d.commune, d.type, d.chef, d.auteur, d.grade):
            with self.subTest(ressource), self.assertRaises(ProtectedError):
                ressource.delete()
        mission.delete()
        self.assertFalse(m.EvenementMission.objects.exists() or m.AffectationAgent.objects.exists())
        self.assertTrue(m.Agent.objects.filter(pk=d.agent.pk).exists())


class StructureTests(ModeleTestCase):
    def test_position_calculee(self):
        structure = self.d.structure
        structure.refresh_from_db()
        self.assertEqual((structure.position.x, structure.position.y), (-7.5, 31.5))
        self.assertEqual(structure.position.srid, 4326)
        structure.longitude = -8
        structure.save()
        structure.refresh_from_db()
        self.assertEqual(structure.position.x, -8)
        self.assertIsNone(
            RescueTeam.objects.get(pk=RescueTeam.objects.create(name="Sans position").pk).position
        )

    def test_recherche_spatiale(self):
        from django.contrib.gis.measure import D

        proches = RescueTeam.objects.filter(
            position__dwithin=(Point(-7.5, 31.5, srid=4326), 0.1)
        )
        self.assertEqual(list(proches), [self.d.structure])
        self.assertFalse(
            RescueTeam.objects.filter(
                position__distance_lte=(Point(-5, 34, srid=4326), D(km=50))
            ).exists()
        )

    def test_hierarchie(self):
        pk = self.d.structure.pk
        modifier = RescueTeam.objects.filter(pk=pk).update
        self.refuse("structure_parent_ck", modifier, parent=pk)
        self.refuse("structure_niveau_ck", modifier, niveau="autre")


class AdminTests(ModeleTestCase):
    def test_toutes_les_pages(self):
        admin = User.objects.create_superuser("admin.fictif", password="motdepasse-fictif")
        self.client.force_login(admin)
        mission = self.mission(position=Point(-7.5, 31.5, srid=4326))
        for modele in admin_site._registry:
            if modele._meta.app_label not in ("missions", "teams", "accounts"):
                continue
            url = f"/admin/{modele._meta.app_label}/{modele._meta.model_name}/"
            with self.subTest(url):
                self.assertEqual(self.client.get(url).status_code, 200)
                self.assertIn(self.client.get(url + "add/").status_code, (200, 403))
        self.assertEqual(self.client.get("/admin/missions/mission/add/").status_code, 403)
        fiche = f"/admin/missions/mission/{mission.pk}/"
        self.assertEqual(self.client.get(fiche + "change/").status_code, 200)
        self.assertEqual(self.client.post(fiche + "delete/", {"post": "yes"}).status_code, 403)
