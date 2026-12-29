"""Matrice d'accès : chaque action de l'API, pour chaque rôle. Données fictives uniquement.

`test_toutes_les_actions_sont_couvertes` échoue si une route est ajoutée sans figurer ici.
"""

import tempfile

from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction
from django.test import override_settings
from django.urls import get_resolver, resolve
from rest_framework.test import APITestCase

from apps.audit.models import AuditEntry
from apps.cartographie.models import PointInteret
from apps.cartographie.services import modifier
from apps.documents.models import Document
from apps.missions import models as m
from apps.missions.tests.test_api import corps, creer_monde, heure

# « total » : profil admin. « admin » : habilitation technique, sans droit sur les missions.
ROLES = {
    "total", "inspection", "cmd_regional", "cmd_provincial",
    "chef_unite", "operateur", "lecteur", "admin", "aucun",
}  # fmt: skip
TOUS = ROLES
TOTAL = {"total"}
COMMANDEMENTS = TOTAL | {"inspection", "cmd_regional", "cmd_provincial"}
CONDUITE = TOTAL | {"cmd_provincial", "chef_unite"}
SAISIE = CONDUITE | {"operateur"}
INTERNE = COMMANDEMENTS | SAISIE
LECTURE = INTERNE | {"lecteur"}


# (méthode, adresse, corps, rôles autorisés).
MATRICE = [
    ("get", "users/", None, TOUS),
    ("get", "users/me/", None, TOUS),
    ("get", "users/{cible}/", None, TOTAL),
    ("post", "users/", {"username": "nouveau", "password": "Fictif-Test-2026"}, TOTAL),
    ("put", "users/{cible}/", {"username": "cible.test"}, TOTAL),
    ("patch", "users/{cible}/", {"role": "admin"}, TOTAL),
    ("delete", "users/{cible}/", None, TOTAL),
    ("get", "teams/", None, TOUS),
    ("get", "teams/{unite}/", None, TOUS),
    ("post", "teams/", {"name": "Fictive", "type": "autre"}, TOTAL),
    ("put", "teams/{unite}/", {"name": "Fictive", "type": "autre"}, TOTAL),
    ("patch", "teams/{unite}/", {"name": "Fictive"}, TOTAL),
    ("delete", "teams/{libre}/", None, TOTAL),
    ("get", "maps/pois/", None, TOUS),
    ("get", "maps/pois/{poi}/", None, TOUS),
    ("get", "maps/pois/geojson/", None, TOUS),
    ("get", "maps/pois/export/", None, TOUS),
    ("post", "maps/pois/", {"nom": "A", "categorie": "sante", "source": "T"}, TOTAL),
    ("put", "maps/pois/{poi}/", {"nom": "A", "categorie": "sante", "source": "T"}, TOTAL),
    ("patch", "maps/pois/{poi}/", {"nom": "B"}, TOTAL),
    ("delete", "maps/pois/{poi}/", None, TOTAL),
    ("post", "maps/pois/{poi}/restaurer/", None, TOTAL),
    ("post", "maps/pois/import/", "fichier", TOTAL),
    ("get", "maps/regions/", None, TOUS),
    ("get", "maps/regions/{region}/", None, TOUS),
    ("get", "maps/provinces/", None, TOUS),
    ("get", "maps/provinces/{province}/", None, TOUS),
    ("get", "maps/communes/", None, TOUS),
    ("get", "maps/communes/{commune}/", None, TOUS),
    # Listes filtrées par périmètre : le contenu est vérifié plus bas.
    ("get", "missions/", None, TOUS),
    ("get", "missions/statistiques/", None, TOUS),
    ("get", "missions/referentiels/", None, TOUS),
    ("get", "missions/agents/", None, TOUS),
    ("get", "missions/vehicules/", None, TOUS),
    ("get", "missions/export/", None, COMMANDEMENTS),
    ("post", "missions/", "mission", SAISIE),
    ("get", "missions/{mission}/", None, LECTURE),
    ("patch", "missions/{mission}/", {"title": "Titre modifié"}, SAISIE),
    ("delete", "missions/{mission}/", None, COMMANDEMENTS),
    ("post", "missions/{mission}/transitions/", {"action": "soumettre"}, CONDUITE),
    # L'inspection ne décide que pour l'art. 21 al. 1.
    ("post", "missions/{mission}/transitions/", {"action": "valider"},
     COMMANDEMENTS - {"inspection"}),
    ("post", "missions/{mission}/consultation-ministre/", "consultation", SAISIE),
    ("get", "missions/{mission}/disponibilites/", None, CONDUITE),
    ("post", "missions/{mission}/personnel/", "agents", CONDUITE),
    ("patch", "missions/{mission}/personnel/{agent}/", {"role": "Agent"}, CONDUITE),
    ("delete", "missions/{mission}/personnel/{agent}/", None, CONDUITE),
    ("post", "missions/{mission}/vehicules/", "vehicules", CONDUITE),
    ("delete", "missions/{mission}/vehicules/{vehicule}/", None, CONDUITE),
    ("put", "missions/{mission}/materiel/{article}/",
     {"planned": 1, "assigned": 0, "condition": "bon"}, CONDUITE),
    ("delete", "missions/{mission}/materiel/{article}/", None, CONDUITE),
    ("post", "missions/{mission}/documents/", "document", SAISIE),
    ("get", "missions/{mission}/documents/{document}/", None, INTERNE),
    ("delete", "missions/{mission}/documents/{document}/", None, SAISIE),
    ("put", "missions/{mission}/compte-rendu/", {"result": "Brouillon"}, SAISIE),
    ("post", "missions/{mission}/compte-rendu/revue/", {"decision": "valider"}, COMMANDEMENTS),
]  # fmt: skip


def actions_declarees():
    """Toutes les actions (vue, nom) des ViewSet de l'API."""

    def parcourir(noeud):
        for motif in noeud.url_patterns:
            if hasattr(motif, "url_patterns"):
                yield from parcourir(motif)
            elif actions := getattr(motif.callback, "actions", None):
                yield from ((motif.callback.cls.__name__, a) for a in actions.values())

    return set(parcourir(get_resolver()))


@override_settings(DATA_ORIGIN="unverified")
class MatriceAccesTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        creer_monde(cls)
        cls.comptes["total"] = cls.admin
        cible = User.objects.create_user("cible.test")
        poi = modifier(PointInteret(), {"nom": "Fictif", "categorie": "sante", "source": "T"})
        cls.ids = {
            "cible": cible.pk, "unite": cls.unite.pk, "libre": cls.soutien.pk, "poi": poi.pk,
            "region": cls.region.pk, "province": cls.province.pk, "commune": cls.commune.pk,
            "agent": cls.agents[0].pk, "vehicule": cls.vehicule.pk, "article": cls.article.pk,
        }  # fmt: skip

    def setUp(self):
        cache.clear()
        dossier = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(dossier.cleanup)
        reglage = override_settings(DOCUMENTS_ROOT=dossier.name)
        reglage.enable()
        self.addCleanup(reglage.disable)
        self.client.force_authenticate(self.admin)
        self.mission = self.client.post("/api/missions/", corps(self), format="json").data["id"]
        self.ids["mission"] = self.mission
        r = self.appeler("post", "missions/{mission}/documents/", "document")
        self.assertEqual(r.status_code, 201, r.data)
        self.ids["document"] = Document.objects.get().pk
        for methode, adresse, contenu in (
            ("post", "missions/{mission}/personnel/", "agents"),
            ("post", "missions/{mission}/vehicules/", "vehicules"),
            ("put", "missions/{mission}/materiel/{article}/",
             {"planned": 1, "assigned": 0, "condition": "bon"}),
        ):  # fmt: skip
            self.assertEqual(self.appeler(methode, adresse, contenu).status_code, 200)

    def appeler(self, methode, adresse, contenu):
        format_ = "json"
        if contenu == "mission":
            contenu = corps(self)
        elif contenu == "agents":
            contenu = {"entries": [{"agent_id": self.agents[0].pk, "role": "Agent"}]}
        elif contenu == "vehicules":
            contenu = {"vehicle_ids": [self.vehicule.pk]}
        elif contenu == "consultation":
            contenu = {
                "consulte_le": heure(heures=-1).isoformat(),
                "moyen": m.ConsultationMinistre._meta.get_field("moyen").choices[0][0],
                "interlocuteur": "Fictif",
            }
        elif contenu == "document":
            fichier = SimpleUploadedFile("ordre.pdf", b"%PDF-1.4 fictif")
            contenu, format_ = {"nature": "piece_mission", "fichier": fichier}, "multipart"
        elif contenu == "fichier":
            fichier = SimpleUploadedFile("a.csv", b"nom;categorie;source\nA;sante;T\n")
            contenu, format_ = {"fichier": fichier}, "multipart"
        return getattr(self.client, methode)(
            "/api/" + adresse.format(**self.ids), contenu, format=None if methode == "get" else format_
        )

    def test_toutes_les_actions_sont_couvertes(self):
        ids = {c: 1 for c in (*self.ids, "document")}
        couvertes = set()
        for methode, adresse, _, _ in MATRICE:
            vue = resolve("/api/" + adresse.format(**ids)).func
            couvertes.add((vue.cls.__name__, vue.actions[methode]))
        self.assertEqual(actions_declarees() - couvertes, set())

    def test_anonyme_refuse_partout(self):
        self.client.force_authenticate(None)
        for methode, adresse, contenu, _ in MATRICE:
            with self.subTest(methode=methode, adresse=adresse):
                self.assertEqual(self.appeler(methode, adresse, contenu).status_code, 401)

    def test_droits_de_chaque_role(self):
        for methode, adresse, contenu, autorises in MATRICE:
            for role in sorted(ROLES):
                with self.subTest(methode=methode, adresse=adresse, corps=contenu, role=role):
                    cache.clear()
                    self.client.force_authenticate(self.comptes[role])
                    with transaction.atomic():
                        r = self.appeler(methode, adresse, contenu)
                        transaction.set_rollback(True)
                    if role in autorises:
                        # 409 : droit accordé, mais l'état de la mission ne s'y prête pas.
                        self.assertIn(r.status_code, (200, 201, 204, 409))
                    else:
                        # 404 : la mission est hors du périmètre, son existence n'est pas révélée.
                        self.assertIn(r.status_code, (403, 404))

    def test_listes_limitees_au_perimetre(self):
        for role in ROLES:
            self.client.force_authenticate(self.comptes[role])
            comptes = self.client.get("/api/users/").data["count"]
            self.assertEqual(comptes > 1, role in TOTAL, role)
            for adresse, autorises in (
                ("missions/", LECTURE),
                ("missions/agents/", INTERNE),
            ):
                with self.subTest(role=role, adresse=adresse):
                    nombre = self.client.get("/api/" + adresse).data["count"]
                    self.assertEqual(nombre > 0, role in autorises)
            total = self.client.get("/api/missions/statistiques/").data["total"]
            self.assertEqual(total > 0, role in LECTURE, role)

    def test_refus_journalises(self):
        self.client.force_authenticate(self.comptes["lecteur"])
        self.appeler("post", "teams/", {"name": "x", "type": "autre"})
        trace = AuditEntry.objects.get(resultat="refus")
        self.assertEqual((trace.actor_id, trace.route), (self.comptes["lecteur"].pk, "team-list"))

    def test_donnees_personnelles_masquees(self):
        self.client.force_authenticate(self.comptes["lecteur"])
        liste = self.client.get("/api/users/").data["results"]
        self.assertEqual([u["id"] for u in liste], [self.comptes["lecteur"].pk])
        self.assertNotIn("contact_phone", self.client.get(f"/api/teams/{self.unite.pk}/").data)
