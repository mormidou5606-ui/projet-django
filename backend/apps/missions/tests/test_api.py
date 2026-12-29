"""API des missions : droits, règles de gestion et formats. Données fictives uniquement."""

import shutil
import tempfile
from datetime import timedelta
from pathlib import Path
from threading import Barrier, Thread

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test import TransactionTestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from apps.accounts.models import Habilitation
from apps.audit.models import AuditEntry
from apps.documents.models import Document
from apps.missions import models as m
from apps.referentiels.models import ArticleMateriel, Grade, TypeMission, TypeVehicule
from apps.referentiels.services import importer_referentiels
from apps.structures.models import Agent, StructureFA, Vehicule
from apps.territoire.models import Commune, Province, Region

URL = "/api/missions/"
PDF = b"%PDF-1.4 contenu fictif"


def heure(jours=0, heures=0):
    return timezone.now() + timedelta(days=jours, hours=heures)


def creer_monde(d):
    """Inspection > région > province > unités, avec un compte par rôle."""
    importer_referentiels()
    d.region = Region.objects.create(code="ZZ-01", nom="Région fictive")
    d.province = Province.objects.create(code="ZZ.1", nom="Province fictive", region=d.region)
    d.province_b = Province.objects.create(code="ZZ.2", nom="Province B", region=d.region)
    d.commune = Commune.objects.create(nom="Commune fictive", province=d.province)
    d.commune_b = Commune.objects.create(nom="Commune B", province=d.province_b)

    def structure(nom, type_, niveau, parent=None, **champs):
        return StructureFA.objects.create(
            name=nom, type=type_, niveau=niveau, parent=parent, **champs
        )

    d.ig = structure("IG fictive", "inspection", "inspection")
    d.reg = structure(
        "Région FA fictive", "commandement_regional", "commandement_regional", d.ig, region=d.region
    )
    d.prov = structure(
        "Province FA fictive",
        "commandement_provincial",
        "commandement_provincial",
        d.reg,
        province=d.province,
    )
    d.unite = structure("Unité A fictive", "unite_intervention", "unite", d.prov)
    d.garde = structure("Garde fictive", "garde_territoriale", "unite", d.prov)
    d.ailleurs = structure("Unité ailleurs", "unite_intervention", "unite")
    d.soutien = structure("Soutien fictif", "unite_soutien", "unite")

    d.admin = User.objects.create_user("admin.fictif")
    d.admin.profile.role = "admin"
    d.admin.profile.save()
    d.comptes = {"aucun": User.objects.create_user("sans.droit")}
    for role, s in (
        ("inspection", d.ig),
        ("cmd_regional", d.reg),
        ("cmd_provincial", d.prov),
        ("chef_unite", d.unite),
        ("operateur", d.unite),
        ("lecteur", d.unite),
        ("admin", d.ig),
    ):
        user = User.objects.create_user(f"{role}.test")
        Habilitation.objects.create(user=user, role=role, structure=s, accorde_par=d.admin)
        d.comptes[role] = user

    d.grade = Grade.objects.get(code="mokhazni")
    d.agents = [
        Agent.objects.create(
            matricule=f"FICTIF-{i}", nom=f"Nom{i}", prenom="Agent", grade=d.grade, structure=d.unite
        )
        for i in range(4)
    ]
    d.type_vehicule = TypeVehicule.objects.get(code="ambulance")
    d.vehicule = Vehicule.objects.create(
        immatriculation="FICTIF-V1", type=d.type_vehicule, structure=d.unite
    )
    d.article = ArticleMateriel.objects.get(designation="Radios portatives")
    d.article.stock_total = 10
    d.article.save()


def corps(d, **champs):
    return {
        "title": "Mission fictive",
        "type": "maintien_ordre",
        "objective": "Objectif fictif de test",
        "priority": "normale",
        "authority": "Autorité fictive",
        "order_ref": "OM-TEST/1",
        "province": "ZZ.1",
        "commune": "Commune fictive",
        "place": "Lieu fictif",
        "start_at": heure(1).isoformat(),
        "end_at": heure(3).isoformat(),
        "unit_id": d.unite.pk,
        "chief": "Chef fictif",
        "staff": 3,
        **champs,
    }


class ApiMissionTestCase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        creer_monde(cls)

    def setUp(self):
        dossier = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, dossier, ignore_errors=True)
        reglage = override_settings(DOCUMENTS_ROOT=dossier)
        reglage.enable()
        self.addCleanup(reglage.disable)
        self.dossier = Path(dossier)
        self.comme("chef_unite")

    def comme(self, role):
        self.client.force_authenticate(self.admin if role == "total" else self.comptes[role])

    def appel(self, methode, chemin="", donnees=None, attendu=200, **options):
        r = getattr(self.client, methode)(
            URL + chemin, donnees, format=options.pop("format", "json"), **options
        )
        self.assertEqual(r.status_code, attendu, getattr(r, "data", r))
        return getattr(r, "data", r)

    def creer(self, attendu=201, **champs):
        return self.appel("post", "", corps(self, **champs), attendu)

    def agir(self, pk, action, attendu=200, role=None, **champs):
        if role:
            self.comme(role)
        return self.appel("post", f"{pk}/transitions/", {"action": action, **champs}, attendu)

    def deposer(self, pk, nature="ordre_mission", nom="ordre.pdf", contenu=PDF, attendu=201):
        fichier = SimpleUploadedFile(nom, contenu, content_type="application/pdf")
        return self.appel(
            "post",
            f"{pk}/documents/",
            {"nature": nature, "fichier": fichier},
            attendu,
            format="multipart",
        )

    def affecter(self, pk, *lignes, attendu=200):
        entrees = [{"agent_id": self.agents[i].pk, "role": role} for i, role in lignes]
        return self.appel("post", f"{pk}/personnel/", {"entries": entrees}, attendu)

    def validee(self, **champs):
        self.comme("chef_unite")
        pk = self.creer(**champs)["id"]
        self.deposer(pk)
        self.affecter(pk, (0, "Chef de mission"), (1, "Agent"))
        self.agir(pk, "soumettre")
        self.agir(pk, "valider", role="cmd_provincial")
        self.comme("chef_unite")
        return pk

    def demarree(self):
        pk = self.validee()
        self.agir(pk, "demarrer")
        # Début reculé pour pouvoir saisir une fin effective passée.
        m.Mission.objects.filter(pk=pk).update(debut_effectif=heure(heures=-5))
        return pk

    def rapport(self, **champs):
        return {
            "actual_end_at": heure(heures=-1).isoformat(),
            "result": "Résultat fictif complet",
            "objectives": "atteints",
            "observations": "Observations fictives",
            "incidents": [
                {"at": heure(heures=-2).isoformat(), "level": "faible", "text": "Incident fictif"}
            ],
            **champs,
        }


class CreationTests(ApiMissionTestCase):
    def test_creation_au_format_du_frontend(self):
        r = self.creer(
            vehicles={"ambulance": 2, "minibus": ""},
            equipment=["Radios portatives"],
            latitude=32.0,
            longitude=-6.0,
        )
        annee = timezone.localdate().year
        self.assertEqual(r["reference"], f"FA-{annee}-001")
        self.assertEqual(r["status"], "planifiee")
        self.assertEqual(r["vehicles"], {"ambulance": 2})
        self.assertEqual(r["equipment"], ["Radios portatives"])
        self.assertEqual((r["region"], r["province"], r["commune"]), ("ZZ-01", "ZZ.1", "Commune fictive"))
        self.assertEqual((r["latitude"], r["longitude"]), (32.0, -6.0))
        self.assertEqual([e["kind"] for e in r["history"]], ["creation"])
        self.assertEqual(self.creer()["reference"], f"FA-{annee}-002")

    def test_elements_3d(self):
        generique = {"grade": None, "vehicule": None}
        agent = {
            "modele": "agent", "nom": "Agent FA", **generique,
            "latitude": 32.0, "longitude": -6.0, "orientation": 0,
        }  # fmt: skip
        fourgon = {
            "modele": "fourgon", "nom": "Fourgon FA", **generique,
            "latitude": 32.0001, "longitude": -6.0, "orientation": 90,
        }  # fmt: skip
        r = self.creer(elements=[agent, fourgon])
        self.assertEqual(r["elements"], [agent, fourgon])
        ligne = self.client.get("/api/missions/").data["results"][0]
        self.assertEqual([dict(e) for e in ligne["elements"]], [agent, fourgon])

        # Une modification sans éléments ne les touche pas ; une liste identique n'est pas un changement.
        chemin = f"{r['id']}/"
        r = self.appel("patch", chemin, {"title": "Titre fictif modifié"}, 200)
        self.assertEqual(r["elements"], [agent, fourgon])
        version = r["version"]
        r = self.appel("patch", chemin, {"elements": [agent, fourgon]}, 200)
        self.assertEqual(r["version"], version)
        r = self.appel("patch", chemin, {"elements": [fourgon]}, 200)
        self.assertEqual(r["elements"], [fourgon])
        self.assertIn("éléments 3D", r["history"][-1]["detail"] + r["history"][0]["detail"])

        for refus in (
            {**agent, "modele": "char"},
            {**agent, "latitude": 48.85, "longitude": 2.35},
            {**agent, "latitude": None, "longitude": None},
            {**agent, "orientation": 360},
            {"modele": "agent"},
            {"latitude": 32.0, "longitude": -6.0},
        ):
            with self.subTest(refus):
                self.assertIn("elements", self.appel("patch", chemin, {"elements": [refus]}, 400)["errors"])
        self.appel("patch", chemin, {"elements": [agent] * 51}, 400)
        self.assertEqual(self.appel("patch", chemin, {"elements": []}, 200)["elements"], [])

    def test_groupes_de_mission(self):
        def agent(metres, modele="agent"):
            return {"modele": modele, "latitude": 32 + metres / 111195, "longitude": -6.0}

        def ids(reponse):
            return [g["id"] for g in reponse["groups"]]

        # Deux groupes éloignés ; l'agent isolé à 60 m rejoint le plus proche.
        nord = [agent(200), agent(207)]
        r = self.creer(elements=[agent(0, "fourgon"), agent(5), agent(60), *nord])
        self.assertEqual([(g["personnel"], g["vehicles"]) for g in r["groups"]], [(2, 1), (2, 0)])
        a, b = ids(r)
        self.assertRegex(a, r"^GM-\d{2,}$")
        self.assertNotIn("GM-", str(r["elements"]))

        # Un groupe modifié garde son numéro ; un groupe retiré ne rend pas le sien.
        chemin = f"{r['id']}/"
        r = self.appel("patch", chemin, {"elements": [*nord, agent(214)]}, 200)
        self.assertEqual(r["groups"], [{"id": b, "personnel": 3, "vehicles": 0}])
        r = self.appel("patch", chemin, {"elements": [*nord, agent(0), agent(5)]}, 200)
        self.assertEqual(ids(r)[0], b)
        self.assertNotIn(a, ids(r))

        # Sans éléments : aucun groupe. Tous isolés : un seul. Numéros uniques entre missions.
        autre = self.creer(elements=[agent(0), agent(100), agent(200)])
        self.assertEqual([g["personnel"] for g in autre["groups"]], [3])
        self.assertFalse(set(ids(autre)) & set(ids(r)))
        self.assertEqual(self.appel("patch", chemin, {"elements": []}, 200)["groups"], [])

        # Hors périmètre, la fiche et ses groupes restent introuvables.
        self.client.force_authenticate(self.comptes["aucun"])
        self.assertEqual(self.client.get(f"{URL}{chemin}").status_code, 404)

    def test_elements_grades_et_vehicules(self):
        place = {"latitude": 32.0, "longitude": -6.0, "orientation": 45}
        inspecteur = {"grade": "inspecteur_1", **place}
        # Le modèle vient de l'administration : celui de la saisie est ignoré.
        r = self.creer(elements=[{**inspecteur, "modele": "agent"}])
        element = r["elements"][0]
        self.assertEqual(
            (element["nom"], element["modele"], element["grade"], element["vehicule"]),
            ("Inspecteur de 1ère classe", "capitaine", "inspecteur_1", None),
        )
        chemin = f"{r['id']}/"
        Grade.objects.filter(code="mokhazni").update(modele_3d=None)
        for refus in (
            {"grade": "mokhazni", **place},  # aucun modèle réglé
            {"grade": "capitaine", **place},  # grade FAR, pas FA
            {"vehicule": "ambulance", **place},
            {"grade": "inspecteur_1", "vehicule": "ambulance", **place},
        ):
            with self.subTest(refus):
                self.assertIn("elements", self.appel("patch", chemin, {"elements": [refus]}, 400)["errors"])
        TypeVehicule.objects.filter(code="ambulance").update(modele_3d="fourgon")
        r = self.appel("patch", chemin, {"elements": [inspecteur, {"vehicule": "ambulance", **place}]}, 200)
        self.assertEqual([e["nom"] for e in r["elements"]], ["Inspecteur de 1ère classe", "Ambulance"])
        with self.assertNumQueries(7):  # une requête par relation, quel que soit le nombre d'éléments
            self.client.get("/api/missions/")

    def test_palette(self):
        def ambulance():
            return next(t for t in self.appel("get", "referentiels/")["vehicle_types"] if t["code"] == "ambulance")

        r = self.appel("get", "referentiels/")
        self.assertEqual(
            r["grades"][0],
            {
                "code": "ip_exceptionnelle",
                "libelle": "Inspecteur principal de classe exceptionnelle",
                "corps": "Inspecteurs principaux",
                "modele": "colonel",
            },
        )
        self.assertEqual([g["modele"] for g in r["grades"][-3:]], ["agent"] * 3)
        self.assertEqual((ambulance()["total"], ambulance()["disponibles"]), (1, 1))
        self.vehicule.etat = "maintenance"
        self.vehicule.save()
        self.assertEqual((ambulance()["total"], ambulance()["disponibles"]), (1, 0))
        self.comme("aucun")
        self.assertEqual(ambulance()["total"], 0)

    def test_zone_tracee(self):
        zone = [[-6.0, 32.0], [-5.99, 32.0], [-5.99, 32.01]]
        r = self.creer(zone=zone)
        self.assertEqual(r["zone"], zone)
        self.assertEqual(self.client.get("/api/missions/").data["results"][0]["zone"], zone)
        chemin = f"{r['id']}/"
        self.assertEqual(self.appel("patch", chemin, {"zone": zone}, 200)["version"], r["version"])
        for refus in (
            zone[:2],
            zone * 34,
            "zone",
            [[-6.0], *zone[1:]],
            [["x", 32.0], *zone[1:]],
            [[2.35, 48.85], *zone[1:]],
            [[-6.0, 32.0], [-5.99, 32.01], [-5.99, 32.0], [-6.0, 32.01]],  # côtés croisés
            [[-6.0, 32.0], [-5.99, 32.0], [-5.98, 32.0]],  # points alignés
        ):
            with self.subTest(refus):
                self.assertIn("zone", self.appel("patch", chemin, {"zone": refus}, 400)["errors"])
        r = self.appel("patch", chemin, {"zone": None}, 200)
        self.assertIsNone(r["zone"])
        self.assertIn("zone", r["history"][-1]["detail"] + r["history"][0]["detail"])

    def test_saisies_invalides(self):
        for champ, valeur in (
            ("title", "abc"),
            ("objective", "court"),
            ("type", "inconnu"),
            ("priority", "extreme"),
            ("commune", "Commune B"),
            ("start_at", heure(-1).isoformat()),
            ("end_at", heure(0).isoformat()),
            ("end_at", heure(400).isoformat()),
            ("staff", 0),
            ("staff", 2001),
            ("vehicles", {"ambulance": 51}),
            ("vehicles", {"fusee": 1}),
            ("vehicles", {"ambulance": True}),
            ("vehicles", ["ambulance"]),
            ("equipment", ["Inconnu"]),
            ("notes", "x" * 1001),
            ("unit_id", 999999),
        ):
            with self.subTest(champ=champ, valeur=str(valeur)[:20]):
                self.assertIn(champ, self.creer(400, **{champ: valeur})["errors"])
        self.assertEqual(m.Mission.objects.count(), 0)

    def test_formulaire_simplifie(self):
        saisie = corps(self)
        for retire in ("priority", "place", "chief", "staff"):
            del saisie[retire]
        r = self.appel("post", "", saisie, 201)
        self.assertEqual(
            (r["priority"], r["place"], r["chief"], r["staff"]),
            ("normale", "Commune fictive", "", None),
        )
        self.assertEqual((r["fondement_emploi"], r["confidentialite"]), ("cmd_provincial", "normal"))
        # Sans effectif prévu, aucun plafond ; le lieu déduit suit la commune.
        self.affecter(r["id"], (0, "Chef de mission"), (1, "Agent"), (2, "Agent"))
        r = self.appel("patch", f"{r['id']}/", {"province": "ZZ.2", "commune": "Commune B"})
        self.assertEqual((r["commune"], r["place"]), ("Commune B", "Commune B"))
        self.comme("cmd_provincial")
        self.appel("get", "export/?sortie=csv")

    def test_modification_conserve_les_champs_retires_du_formulaire(self):
        self.comme("total")
        historique = {
            "priority": "haute", "place": "Poste fictif", "chief": "Chef fictif", "staff": 7,
            "confidentialite": "restreint", "vehicles": {"ambulance": 2},
            "equipment": ["Radios portatives"], "equipment_other": "Cordes",
            "fondement_emploi": "intervention_generale", "authorization_ref": "REF-1",
            "delegate": "ministre", "latitude": 32.0, "longitude": -6.0,
        }  # fmt: skip
        pk = self.creer(**historique)["id"]
        TypeMission.objects.filter(code="maintien_ordre").update(actif=False)
        r = self.appel(
            "patch",
            f"{pk}/",
            {
                "title": "Titre corrigé", "type": "maintien_ordre", "order_ref": "OM-2",
                "province": "ZZ.2", "commune": "Commune B",
            },  # fmt: skip
        )
        self.assertEqual((r["title"], r["type"], r["commune"]), ("Titre corrigé", "maintien_ordre", "Commune B"))
        self.assertEqual({champ: r[champ] for champ in historique}, historique)
        self.assertIn("type", self.creer(400, type="maintien_ordre")["errors"])

    def test_modification_historique_et_version(self):
        r = self.creer()
        pk = r["id"]
        r = self.appel("patch", f"{pk}/", {"title": "Nouveau titre", "version": r["version"]})
        self.assertEqual((r["title"], r["version"]), ("Nouveau titre", 2))
        self.assertIn("intitulé", r["history"][-1]["detail"])
        evenement = m.EvenementMission.objects.filter(mission=pk).last()
        self.assertEqual(evenement.donnees["intitule"], ["Mission fictive", "Nouveau titre"])
        self.appel("patch", f"{pk}/", {"title": "Autre titre", "version": 1}, 409)
        self.assertEqual(self.appel("patch", f"{pk}/", {"title": "Nouveau titre"})["version"], 2)

    def test_statut_et_reference_non_modifiables(self):
        r = self.creer(status="terminee", reference="FA-1999-001")
        self.assertEqual(r["status"], "planifiee")
        r = self.appel("patch", f"{r['id']}/", {"status": "validee"})
        self.assertEqual(r["status"], "planifiee")

    def test_suppression_reservee_aux_missions_jamais_soumises(self):
        pk = self.creer()["id"]
        self.deposer(pk)
        self.appel("delete", f"{pk}/", attendu=403)
        self.comme("cmd_provincial")
        with self.captureOnCommitCallbacks(execute=True):
            self.appel("delete", f"{pk}/", attendu=204)
        self.assertEqual([f for f in self.dossier.rglob("*") if f.is_file()], [])
        self.comme("chef_unite")
        pk = self.creer()["id"]
        self.deposer(pk)
        self.agir(pk, "soumettre")
        self.agir(pk, "refuser", role="cmd_provincial", reason="À compléter")
        self.appel("delete", f"{pk}/", attendu=409)


class PerimetreEcritureTests(ApiMissionTestCase):
    def test_structure_desactivee(self):
        self.comme("total")
        StructureFA.objects.filter(pk=self.unite.pk).update(actif=False)
        self.assertIn("unit_id", self.creer(attendu=400)["errors"])

    def test_mission_confiee_hors_du_perimetre(self):
        """Une écriture ne doit ni sortir la mission du périmètre, ni en révéler le contenu."""
        pk = self.creer()["id"]
        r = self.client.patch(f"{URL}{pk}/", {"unit_id": self.ailleurs.pk}, format="json")
        self.assertIn(r.status_code, (400, 403))
        self.assertEqual(m.Mission.objects.get(pk=pk).structure, self.unite)


class FondementTests(ApiMissionTestCase):
    def setUp(self):
        super().setUp()
        self.comme("cmd_provincial")

    def test_garde_territoriale_dans_sa_province(self):
        base = {"fondement_emploi": "garde_territoriale"}
        self.creer(400, **base)
        ailleurs = {"province": "ZZ.2", "commune": "Commune B"}
        self.creer(400, **base, unit_id=self.garde.pk, **ailleurs)
        self.creer(**base, unit_id=self.garde.pk)

    def test_intervention_generale_validee_par_l_inspection(self):
        base = {"fondement_emploi": "intervention_generale"}
        erreurs = self.creer(400, **base)["errors"]
        self.assertEqual(set(erreurs), {"authorization_ref", "delegate"})
        pk = self.creer(**base, authorization_ref="REF-FICTIVE", delegate="ministre")["id"]
        self.deposer(pk)
        self.agir(pk, "soumettre")
        self.agir(pk, "valider", 403)
        self.agir(pk, "valider", 403, role="cmd_regional")
        self.agir(pk, "valider", role="inspection")
        transition = m.Transition.objects.get(mission=pk, action="valider")
        self.assertEqual(transition.habilitation.role, "inspection")

    def test_fondement_fige_apres_soumission(self):
        pk = self.creer()["id"]
        self.deposer(pk)
        self.agir(pk, "soumettre")
        corps_ = {
            "fondement_emploi": "intervention_generale",
            "authorization_ref": "REF",
            "delegate": "ministre",
        }
        self.appel("patch", f"{pk}/", corps_, 409)

    def test_urgence_demarree_puis_regularisee(self):
        urgence = {"fondement_emploi": "urgence_gouverneur", "start_at": heure(heures=-1).isoformat()}
        self.creer(400, **urgence, unit_id=self.garde.pk)
        self.creer(400, **urgence, province="ZZ.2", commune="Commune B")
        pk = self.creer(**urgence)["id"]
        self.affecter(pk, (0, "Chef de mission"))
        self.agir(pk, "demarrer", 409)
        consultation = {
            "consulte_le": heure(heures=-1).isoformat(),
            "moyen": "telephone",
            "interlocuteur": "Interlocuteur fictif",
        }
        self.appel("post", f"{pk}/consultation-ministre/", consultation, 201)
        self.appel("post", f"{pk}/consultation-ministre/", consultation, 409)
        r = self.agir(pk, "demarrer")
        self.assertEqual((r["status"], r["needs_regularization"]), ("en_cours", True))

        m.Mission.objects.filter(pk=pk).update(debut_effectif=heure(heures=-5))
        self.appel("put", f"{pk}/compte-rendu/?submit=1", self.rapport())
        self.appel("post", f"{pk}/compte-rendu/revue/", {"decision": "valider"})
        self.agir(pk, "cloturer", 409)
        self.agir(pk, "regulariser", 403, role="chef_unite")
        self.assertFalse(self.agir(pk, "regulariser", role="cmd_provincial")["needs_regularization"])
        self.agir(pk, "regulariser", 409)
        self.assertEqual(self.agir(pk, "cloturer")["status"], "terminee")

    def test_mission_ordinaire_ne_demarre_pas_sans_validation(self):
        pk = self.creer()["id"]
        self.affecter(pk, (0, "Chef de mission"))
        self.agir(pk, "demarrer", 409)
        self.agir(pk, "regulariser", 409)


class CycleTests(ApiMissionTestCase):
    def test_cycle_complet(self):
        pk = self.creer()["id"]
        self.agir(pk, "soumettre", 409)
        self.deposer(pk)
        self.agir(pk, "soumettre")
        self.agir(pk, "valider", 403)
        self.agir(pk, "refuser", 400, role="cmd_provincial", reason=" abc ")
        r = self.agir(pk, "refuser", reason="À compléter")
        self.assertEqual((r["status"], r["refusal"]["reason"]), ("planifiee", "À compléter"))
        self.agir(pk, "soumettre", role="chef_unite")
        self.assertIsNone(self.agir(pk, "valider", role="cmd_provincial")["refusal"])
        self.agir(pk, "demarrer", 409, role="chef_unite")
        self.affecter(pk, (0, "Chef de mission"))
        r = self.agir(pk, "demarrer")
        self.assertEqual(r["report"]["status"], "brouillon")
        self.assertIsNotNone(r["started_at"])
        self.agir(pk, "suspendre", 400)
        self.assertIsNotNone(self.agir(pk, "suspendre", reason="Météo fictive")["suspension"])
        self.assertIsNone(self.agir(pk, "reprendre")["suspension"])
        self.agir(pk, "cloturer", 409, role="cmd_provincial")
        self.assertEqual(
            list(m.Transition.objects.filter(mission=pk).values_list("action", flat=True)),
            ["soumettre", "refuser", "soumettre", "valider", "demarrer", "suspendre", "reprendre"],
        )

    def test_mission_fermee_en_lecture_seule(self):
        pk = self.validee()
        piece = self.deposer(pk, "piece_mission")["id"]
        self.agir(pk, "annuler", 403, reason="Motif fictif")
        self.agir(pk, "annuler", role="cmd_provincial", reason="Motif fictif")
        self.appel("patch", f"{pk}/", {"title": "Interdit ici"}, 409)
        self.affecter(pk, (2, "Agent"), attendu=409)
        self.appel("delete", f"{pk}/personnel/{self.agents[0].pk}/", attendu=409)
        self.appel("post", f"{pk}/vehicules/", {"vehicle_ids": [self.vehicule.pk]}, 409)
        self.deposer(pk, "piece_mission", attendu=409)
        self.appel("delete", f"{pk}/documents/{piece}/", attendu=409)
        for action in ("soumettre", "demarrer", "annuler"):
            self.agir(pk, action, 409, reason="Motif fictif")

    def test_actions_proposees_selon_le_role(self):
        pk = self.creer()["id"]
        r = self.appel("get", f"{pk}/")
        self.assertEqual([a["action"] for a in r["actions"]], ["soumettre"])
        self.assertIn("ordre de mission", r["actions"][0]["blocker"])
        self.comme("cmd_provincial")
        r = self.appel("get", f"{pk}/")
        self.assertEqual([a["action"] for a in r["actions"]], ["soumettre", "annuler"])


class CompteRenduTests(ApiMissionTestCase):
    def test_redaction_soumission_revue_cloture(self):
        pk = self.demarree()
        cr = f"{pk}/compte-rendu/"
        self.comme("operateur")
        r = self.appel("put", cr, {"result": "Brouillon", "actual_end_at": "", "objectives": ""})
        self.assertEqual(r["report"]["result"], "Brouillon")
        self.appel("put", cr + "?submit=1", self.rapport(), 403)
        self.comme("chef_unite")
        self.deposer(pk, "piece_compte_rendu")
        r = self.appel("put", cr + "?submit=1", self.rapport())["report"]
        self.assertEqual((r["status"], len(r["incidents"]), len(r["attachments"])), ("soumis", 1, 1))
        self.assertEqual(r["submitted_by"], "chef_unite.test")
        self.appel("put", cr, self.rapport(), 409)
        self.deposer(pk, "piece_compte_rendu", attendu=409)
        revue = f"{pk}/compte-rendu/revue/"
        self.appel("post", revue, {"decision": "valider"}, 403)
        self.comme("cmd_provincial")
        self.appel("post", revue, {"decision": "refuser", "reason": "x"}, 400)
        r = self.appel("post", revue, {"decision": "refuser", "reason": "À préciser"})["report"]
        self.assertEqual((r["status"], r["refusal_reason"]), ("refuse", "À préciser"))
        self.appel("put", cr + "?submit=1", self.rapport())
        self.appel("post", revue, {"decision": "valider"})
        self.assertEqual(self.agir(pk, "cloturer")["status"], "terminee")

    def test_controles(self):
        pk = self.demarree()
        cr = f"{pk}/compte-rendu/?submit=1"
        incident = {"level": "faible", "text": "Fictif"}
        for champ, valeur in (
            ("actual_end_at", heure(1).isoformat()),
            ("actual_end_at", heure(-1).isoformat()),
            ("actual_end_at", ""),
            ("result", "court"),
            ("observations", ""),
            ("objectives", ""),
            ("objectives", "inconnu"),
            ("incidents", [{**incident, "at": heure(1).isoformat()}]),
            ("incidents", [{**incident, "at": heure(-9).isoformat()}]),
        ):
            with self.subTest(champ=champ, valeur=str(valeur)[:30]):
                r = self.appel("put", cr, self.rapport(**{champ: valeur}), 400)
                self.assertIn(champ, r["errors"])
        r = self.appel("put", cr, self.rapport(objectives="partiels"), 400)
        self.assertIn("objectives_detail", r["errors"])
        self.assertEqual(m.Incident.objects.count(), 0)

    def test_indisponible_avant_le_demarrage(self):
        self.appel("put", f"{self.creer()['id']}/compte-rendu/", {}, 409)


class AffectationTests(ApiMissionTestCase):
    def test_personnel_et_chef_unique(self):
        pk = self.creer()["id"]
        self.affecter(pk, (0, "Chef de mission"), (1, "Chef de mission"), attendu=400)
        self.affecter(pk, (0, "Agent"), (0, "Agent"), attendu=400)
        r = self.affecter(pk, (0, "Chef de mission"), (1, "Agent"))
        self.assertEqual(r["chief_id"], self.agents[0].pk)
        self.affecter(pk, (0, "Agent"), attendu=409)
        r = self.appel("patch", f"{pk}/personnel/{self.agents[1].pk}/", {"role": "Chef de mission"})
        self.assertEqual(r["chief_id"], self.agents[1].pk)
        roles = {p["agent_id"]: p["role"] for p in r["personnel"]}
        self.assertEqual(roles[self.agents[0].pk], "Adjoint au chef de mission")
        r = self.appel("delete", f"{pk}/personnel/{self.agents[1].pk}/")
        self.assertIsNone(r["chief_id"])
        self.appel("delete", f"{pk}/personnel/{self.agents[1].pk}/", attendu=404)

    def test_effectif(self):
        pk = self.creer(staff=2)["id"]
        self.affecter(pk, (0, "Agent"), (1, "Agent"), (2, "Agent"), attendu=409)
        self.affecter(pk, (0, "Agent"), (1, "Agent"))
        self.assertIn("staff", self.appel("patch", f"{pk}/", {"staff": 1}, 400)["errors"])

    def test_agent_hors_activite_ou_hors_perimetre(self):
        pk = self.creer()["id"]
        Agent.objects.filter(pk=self.agents[0].pk).update(position="detachement")
        Agent.objects.filter(pk=self.agents[1].pk).update(structure=self.ailleurs)
        self.affecter(pk, (0, "Agent"), attendu=409)
        self.affecter(pk, (1, "Agent"), attendu=400)

    def test_chevauchement_agent_et_vehicule(self):
        a = self.creer()["id"]
        b = self.creer()["id"]
        apres = {"start_at": heure(4).isoformat(), "end_at": heure(5).isoformat()}
        c = self.creer(**apres)["id"]
        self.affecter(a, (0, "Agent"))
        self.assertIn("FA-", self.affecter(b, (0, "Agent"), attendu=409)["detail"])
        self.affecter(c, (0, "Agent"))
        vehicule = {"vehicle_ids": [self.vehicule.pk]}
        self.appel("post", f"{a}/vehicules/", vehicule)
        self.appel("post", f"{b}/vehicules/", vehicule, 409)
        # RG-26 : avancer la mission C la ferait chevaucher la mission A.
        self.appel("patch", f"{c}/", {"start_at": heure(2).isoformat()}, 409)
        r = self.appel("get", f"{b}/disponibilites/")
        self.assertEqual(r["personnel"][self.agents[0].pk]["state"], "busy")
        self.assertEqual(r["personnel"][self.agents[1].pk], {"state": "free"})
        self.assertEqual(r["vehicles"][self.vehicule.pk]["state"], "busy")
        # La fiche suffit pour afficher les affectations, sans relire les listes de ressources.
        fiche = self.appel("get", f"{a}/")
        self.assertEqual(fiche["personnel"][0]["matricule"], "FICTIF-0")
        self.assertEqual(fiche["assigned_vehicles"][0]["plate"], "FICTIF-V1")
        # Une mission annulée libère ses ressources.
        self.agir(a, "annuler", role="cmd_provincial", reason="Motif fictif")
        self.affecter(b, (0, "Agent"))

    def test_la_fiche_donne_les_droits_de_l_utilisateur(self):
        pk = self.creer()["id"]
        for role, attendus, refuses in (
            ("cmd_provincial", {"modifier", "affecter", "valider", "revue"}, set()),
            ("operateur", {"modifier", "rediger"}, {"affecter", "soumettre_cr", "valider"}),
            ("lecteur", set(), {"modifier", "interne"}),
        ):
            self.comme(role)
            droits = set(self.appel("get", f"{pk}/")["rights"])
            self.assertLessEqual(attendus, droits, role)
            self.assertFalse(refuses & droits, role)

    def test_vehicule_en_maintenance_et_unite_de_soutien(self):
        pk = self.creer()["id"]
        v = Vehicule.objects.create(
            immatriculation="FICTIF-V2", type=self.type_vehicule, structure=self.soutien
        )
        ailleurs = Vehicule.objects.create(
            immatriculation="FICTIF-V3", type=self.type_vehicule, structure=self.ailleurs
        )
        self.appel("post", f"{pk}/vehicules/", {"vehicle_ids": [ailleurs.pk]}, 400)
        self.appel("post", f"{pk}/vehicules/", {"vehicle_ids": [v.pk]})
        self.appel("delete", f"{pk}/vehicules/{v.pk}/")
        Vehicule.objects.filter(pk=v.pk).update(etat="maintenance")
        self.appel("post", f"{pk}/vehicules/", {"vehicle_ids": [v.pk]}, 409)

    def test_stock_de_materiel(self):
        a, b = self.creer()["id"], self.creer()["id"]
        ligne = {"planned": 8, "assigned": 7, "condition": "bon"}
        chemin = f"materiel/{self.article.pk}/"
        self.appel("put", f"{a}/{chemin}", {**ligne, "assigned": 9}, 400)
        self.appel("put", f"{a}/{chemin}", ligne)
        self.appel("put", f"{b}/{chemin}", ligne, 409)
        self.appel("put", f"{b}/{chemin}", {**ligne, "assigned": 3})
        r = self.appel("get", f"{b}/disponibilites/")
        self.assertEqual(r["materials"][self.article.pk], 3)
        self.assertEqual(self.appel("delete", f"{a}/{chemin}")["materials"], [])


    def test_stock_et_vehicule_recontroles_au_changement_de_dates(self):
        """RG-26 pour le matériel et les véhicules."""
        apres = {"start_at": heure(4).isoformat(), "end_at": heure(5).isoformat()}
        a, b = self.creer()["id"], self.creer(**apres)["id"]
        ligne = {"planned": 8, "assigned": 8, "condition": "bon"}
        for pk in (a, b):
            self.appel("put", f"{pk}/materiel/{self.article.pk}/", ligne)
        avancer = {"start_at": heure(2).isoformat()}
        r = self.appel("patch", f"{b}/", avancer, 409)
        self.assertIn("stock insuffisant", r["detail"])
        self.appel("delete", f"{b}/materiel/{self.article.pk}/")
        for pk in (a, b):
            self.appel("post", f"{pk}/vehicules/", {"vehicle_ids": [self.vehicule.pk]})
        r = self.appel("patch", f"{b}/", avancer, 409)
        self.assertIn("FICTIF-V1", r["detail"])

    def test_affectations_absentes_ou_desactivees(self):
        pk = self.creer()["id"]
        ligne = {"planned": 1, "assigned": 1, "condition": "bon"}
        self.appel("put", f"{pk}/materiel/999999/", ligne, 404)
        for chemin in ("vehicules", "materiel", "personnel"):
            self.appel("delete", f"{pk}/{chemin}/999999/", attendu=404)
        self.appel("patch", f"{pk}/personnel/999999/", {"role": "Agent"}, 404)
        ArticleMateriel.objects.filter(pk=self.article.pk).update(actif=False)
        self.appel("put", f"{pk}/materiel/{self.article.pk}/", ligne, 409)

    def test_meme_fonction_sans_nouvel_evenement(self):
        pk = self.creer()["id"]
        evenements = len(self.affecter(pk, (0, "Agent"))["history"])
        r = self.appel("patch", f"{pk}/personnel/{self.agents[0].pk}/", {"role": "Agent"})
        self.assertEqual(len(r["history"]), evenements)


class DroitsTests(ApiMissionTestCase):
    def test_authentification_obligatoire(self):
        self.client.force_authenticate(None)
        for chemin in ("", "referentiels/", "statistiques/", "agents/", "vehicules/"):
            self.appel("get", chemin, attendu=401)

    def test_perimetre_de_lecture(self):
        a = self.creer()["id"]
        self.comme("total")
        b = self.creer(unit_id=self.ailleurs.pk, province="ZZ.2", commune="Commune B")["id"]
        c = self.creer(unit_id=self.ailleurs.pk)["id"]
        for role, visibles in (
            ("total", {a, b, c}),
            ("inspection", {a}),
            ("cmd_regional", {a, b, c}),  # ressort territorial : toute la région
            ("cmd_provincial", {a, c}),
            ("chef_unite", {a}),
            ("lecteur", {a}),
            ("aucun", set()),
            ("admin", set()),  # habilitation technique : aucun droit métier
        ):
            with self.subTest(role=role):
                self.comme(role)
                lignes = self.appel("get")["results"]
                self.assertEqual({x["id"] for x in lignes}, visibles)
                self.assertEqual(self.appel("get", "statistiques/")["total"], len(visibles))
                for pk in {a, b, c} - visibles:
                    self.appel("get", f"{pk}/", attendu=404)
                    self.agir(pk, "soumettre", 404 if role != "total" else 409)
        # Le ressort territorial donne la lecture, pas l'écriture.
        self.comme("cmd_provincial")
        self.appel("patch", f"{c}/", {"title": "Interdit ici"}, 403)

    def test_mission_restreinte(self):
        self.comme("total")
        a = self.creer(confidentialite="restreint")["id"]
        b = self.creer(confidentialite="restreint", unit_id=self.ailleurs.pk)["id"]
        self.comme("lecteur")
        self.appel("get", f"{a}/", attendu=404)
        self.comme("cmd_provincial")
        self.appel("get", f"{a}/")
        self.appel("get", f"{b}/", attendu=404)

    def test_donnees_masquees_selon_le_role(self):
        pk = self.validee()
        piece = Document.objects.get(mission=pk).pk
        r = self.appel("get", f"{pk}/")
        self.assertIn("personnel", r)
        self.assertNotIn("authorization_ref", r)
        self.comme("lecteur")
        r = self.appel("get", f"{pk}/")
        for champ in ("personnel", "report", "order_file", "history", "authorization_ref"):
            self.assertNotIn(champ, r)
        self.appel("get", f"{pk}/documents/{piece}/", attendu=403)
        self.assertEqual(self.appel("get", "agents/")["results"], [])
        self.comme("cmd_provincial")
        self.assertIn("authorization_ref", self.appel("get", f"{pk}/"))

    def test_ecriture_par_role(self):
        for role, attendu in (
            ("cmd_provincial", 201),
            ("chef_unite", 201),
            ("operateur", 201),
            ("cmd_regional", 403),
            ("inspection", 403),
            ("lecteur", 403),
            ("aucun", 403),
            ("admin", 403),
        ):
            with self.subTest(role=role):
                self.comme(role)
                self.creer(attendu)
        self.comme("chef_unite")
        self.creer(403, unit_id=self.garde.pk)
        pk = self.creer()["id"]
        self.appel("patch", f"{pk}/", {"unit_id": self.garde.pk}, 403)
        self.comme("operateur")
        self.affecter(pk, (0, "Agent"), attendu=403)
        self.agir(pk, "soumettre", 403)

    def test_habilitation_expiree_ou_future(self):
        self.creer()
        hier, demain = (timezone.localdate() + timedelta(days=j) for j in (-1, 1))
        droits = Habilitation.objects.filter(user=self.comptes["chef_unite"])
        droits.update(date_debut=hier, date_fin=hier)
        self.assertEqual(self.appel("get")["count"], 0)
        droits.update(date_debut=demain, date_fin=None)
        self.assertEqual(self.appel("get")["count"], 0)

    def test_boucle_dans_la_hierarchie(self):
        StructureFA.objects.filter(pk=self.prov.pk).update(parent=self.unite)
        self.creer()
        self.assertEqual(self.appel("get")["count"], 1)

    def test_occupation_hors_perimetre_sans_reference(self):
        self.comme("total")
        autre = self.creer(unit_id=self.ailleurs.pk, province="ZZ.2", commune="Commune B")
        self.affecter(autre["id"], (0, "Agent"))
        self.comme("chef_unite")
        pk = self.creer()["id"]
        detail = self.affecter(pk, (0, "Agent"), attendu=409)["detail"]
        self.assertNotIn(autre["reference"], detail)
        r = self.appel("get", f"{pk}/disponibilites/")
        self.assertEqual(r["personnel"][self.agents[0].pk], {"state": "busy", "ref": None})


class DocumentTests(ApiMissionTestCase):
    def fichiers(self):
        return [f for f in self.dossier.rglob("*") if f.is_file()]

    def test_depot_lecture_retrait(self):
        pk = self.creer()["id"]
        piece = self.deposer(pk)
        self.assertEqual((piece["type"], piece["size"]), ("application/pdf", len(PDF)))
        self.deposer(pk, attendu=409)
        self.assertEqual(len(self.fichiers()), 1)
        r = self.client.get(piece["url"])
        self.assertEqual(b"".join(r.streaming_content), PDF)
        self.assertIn("attachment", r["Content-Disposition"])
        self.assertEqual(r["X-Content-Type-Options"], "nosniff")
        with self.captureOnCommitCallbacks(execute=True):
            self.appel("delete", f"{pk}/documents/{piece['id']}/", attendu=204)
        self.assertEqual(self.fichiers(), [])

    def test_contenus_refuses(self):
        pk = self.creer()["id"]
        for nom, contenu in (
            ("script.pdf", b"<script>alert(1)</script>"),
            ("ordre.html", PDF),
            ("ordre.png", PDF),
            ("vide.pdf", b""),
            ("gros.pdf", PDF + b"0" * (10 * 1024 * 1024)),
        ):
            with self.subTest(nom=nom):
                self.deposer(pk, nom=nom, contenu=contenu, attendu=400)
        self.assertEqual(self.fichiers(), [])

    def test_dix_pieces_au_maximum(self):
        pk = self.creer()["id"]
        for i in range(10):
            self.deposer(pk, nature="piece_mission", nom=f"{i}.pdf")
        self.deposer(pk, nature="piece_mission", nom="11.pdf", attendu=409)
        self.assertEqual(len(self.fichiers()), 10)

    def test_document_ou_mission_introuvable(self):
        pk = self.creer()["id"]
        for methode in ("get", "delete"):
            self.appel(methode, f"{pk}/documents/999999/", attendu=404)
        self.appel("get", "999999/documents/1/", attendu=404)

    def test_document_d_une_autre_mission(self):
        a, b = self.creer()["id"], self.creer()["id"]
        piece = self.deposer(a)["id"]
        self.appel("get", f"{b}/documents/{piece}/", attendu=404)


class ListeEtAuditTests(ApiMissionTestCase):
    def test_filtres_et_statistiques(self):
        a = self.creer(title="Alpha fictive")["id"]
        loin = {"start_at": heure(30).isoformat(), "end_at": heure(31).isoformat()}
        b = self.creer(title="Beta fictive", type="assistance_populations", **loin)["id"]
        self.deposer(b)
        self.agir(b, "soumettre")
        jour = lambda n: (timezone.localdate() + timedelta(days=n)).isoformat()  # noqa: E731
        for params, attendus in (
            ({"search": "alpha"}, {a}),
            ({"search": "FA-"}, {a, b}),
            ({"search": "álphà"}, {a}),
            ({"type": "assistance_populations"}, {b}),
            ({"status": "planifiee"}, {a}),
            ({"group": "a_valider"}, {b}),
            ({"group": "preparation"}, {a, b}),
            ({"group": "ouverte"}, {a, b}),
            ({"unit": self.unite.pk}, {a, b}),
            ({"from": jour(20)}, {b}),
            ({"to": jour(10)}, {a}),
            ({"archives": 1}, set()),
        ):
            with self.subTest(params=params):
                r = self.appel("get", "", params, format=None)
                self.assertEqual({x["id"] for x in r["results"]}, attendus)
        for params in ({"status": "x"}, {"group": "x"}, {"unit": "x"}, {"from": "x"}):
            self.appel("get", "", params, 400, format=None)
        r = self.appel("get", "statistiques/")
        self.assertEqual(
            r, {"total": 2, "preparation": 2, "a_valider": 1, "en_cours": 0, "terminee": 0}
        )

    def test_nombre_de_requetes_constant(self):
        def requetes(chemin):
            with CaptureQueriesContext(connection) as c:
                self.appel("get", chemin)
            return len(c)

        pk = self.creer()["id"]
        self.affecter(pk, (0, "Agent"))
        liste, detail = requetes(""), requetes(f"{pk}/")
        for _ in range(4):
            self.creer()
        self.affecter(pk, (1, "Agent"), (2, "Agent"))
        self.assertEqual(requetes(""), liste)
        affectes = {r["id"]: r["assigned"] for r in self.appel("get", "")["results"]}
        self.assertEqual(affectes.pop(pk), 3)
        self.assertEqual(set(affectes.values()), {0})
        self.assertEqual(requetes(f"{pk}/"), detail)
        self.assertLessEqual(liste, 5)

    def test_referentiels(self):
        r = self.appel("get", "referentiels/")
        self.assertEqual((len(r["types"]), len(r["functions"]), len(r["vehicle_types"])), (4, 8, 6))
        self.assertEqual([u["id"] for u in r["units"]], [self.unite.pk])
        self.assertIn("demarrer", r["rights"])
        self.assertNotIn("valider", r["rights"])

    def test_audit(self):
        user = self.comptes["chef_unite"]
        user.set_password("motdepasse-fictif")
        user.save()
        self.client.force_authenticate(None)
        identifiants = {"username": user.username, "password": "motdepasse-fictif"}
        acces = self.client.post("/api/auth/token/", identifiants).data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {acces}")
        pk = self.creer()["id"]
        piece = self.deposer(pk)
        b"".join(self.client.get(piece["url"]).streaming_content)
        self.agir(pk, "annuler", 403, reason="Motif fictif")
        lignes = AuditEntry.objects.order_by("pk").values_list("action", "resultat", "target")
        self.assertEqual(
            list(lignes),
            [
                ("connexion", "succes", None),
                ("creation", "succes", pk),
                ("depot_document", "succes", pk),
                ("telechargement", "succes", pk),
                ("requete", "refus", pk),
            ],
        )
        self.assertEqual(AuditEntry.objects.first().adresse_ip, "127.0.0.1")


class ConcurrenceTests(TransactionTestCase):
    """Deux requêtes simultanées, sur deux connexions PostgreSQL."""

    def setUp(self):
        creer_monde(self)

    def simultanement(self, *appels):
        depart, codes = Barrier(len(appels)), []

        def executer(methode, chemin, donnees):
            try:
                client = APIClient()
                client.force_authenticate(User.objects.get(username="admin.fictif"))
                depart.wait(timeout=10)
                r = getattr(client, methode)(URL + chemin, donnees, format="json")
                codes.append(r.status_code)
            finally:
                connection.close()

        fils = [Thread(target=executer, args=a) for a in appels]
        for f in fils:
            f.start()
        for f in fils:
            f.join(timeout=30)
        return sorted(codes)

    def test_numeros_agent_et_statut(self):
        creation = ("post", "", corps(self))
        self.assertEqual(self.simultanement(*[creation] * 4), [201] * 4)
        self.assertEqual(
            sorted(m.Mission.objects.values_list("numero", flat=True)), [1, 2, 3, 4]
        )
        a, b = m.Mission.objects.values_list("pk", flat=True)[:2]
        entree = {"entries": [{"agent_id": self.agents[0].pk, "role": "Agent"}]}
        codes = self.simultanement(
            ("post", f"{a}/personnel/", entree), ("post", f"{b}/personnel/", entree)
        )
        self.assertEqual(codes, [200, 409])
        annulation = ("post", f"{a}/transitions/", {"action": "annuler", "reason": "Motif fictif"})
        self.assertEqual(self.simultanement(annulation, annulation), [200, 409])


class ExportMissionsTests(ApiMissionTestCase):
    def setUp(self):
        super().setUp()
        self.client.post(URL, corps(self, title="=Mission A"), format="json")
        self.comme("total")
        self.client.post(
            URL, corps(self, title="Mission ailleurs", unit_id=self.ailleurs.pk), format="json"
        )
        self.assertEqual(m.Mission.objects.count(), 2)

    def exporter(self, role, **params):
        self.comme(role)
        return self.client.get(URL + "export/", params)

    def test_reserve_aux_commandements(self):
        for role in ("aucun", "chef_unite", "operateur", "lecteur", "admin"):
            with self.subTest(role=role):
                self.assertEqual(self.exporter(role).status_code, 403)
        for role in ("inspection", "cmd_regional", "cmd_provincial", "total"):
            with self.subTest(role=role):
                self.assertEqual(self.exporter(role).status_code, 200)

    def test_filtres_perimetre_et_donnees_personnelles(self):
        contenu = self.exporter("inspection", status="terminee").content.decode("utf-8-sig")
        self.assertEqual(len(contenu.splitlines()), 1)
        contenu = self.exporter("total").content.decode("utf-8-sig")
        self.assertEqual(len(contenu.splitlines()), 3)
        self.assertIn(";'=Mission A;", contenu)
        self.assertNotIn("Chef fictif", contenu)
        self.assertNotIn("latitude", contenu)
        self.assertEqual(AuditEntry.objects.filter(action="export", objet_type="mission").count(), 2)
        self.assertEqual(self.exporter("total", sortie="xlsx").status_code, 200)
        self.assertEqual(self.exporter("total", sortie="geojson").status_code, 400)

    def test_droit_calcule_par_habilitation(self):
        """Un commandement ici et une lecture ailleurs n'autorisent pas l'export d'ailleurs."""
        user = self.comptes["cmd_provincial"]
        Habilitation.objects.create(
            user=user, role="chef_unite", structure=self.autre_province(), accorde_par=self.admin
        )
        self.comme("cmd_provincial")
        self.assertEqual(self.client.get(URL).data["count"], 3)
        contenu = self.client.get(URL + "export/").content.decode()
        self.assertNotIn("Mission province B", contenu)

    def autre_province(self):
        unite = StructureFA.objects.create(name="Unité B", type="unite_intervention")
        r = self.client.post(
            URL,
            corps(self, title="Mission province B", unit_id=unite.pk, province="ZZ.2", commune="Commune B"),
            format="json",
        )
        self.assertEqual(r.status_code, 201, r.data)
        return unite
