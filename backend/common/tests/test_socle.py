"""Erreurs, tableaux, exports et commandes communs. Données fictives uniquement."""

import json
import tempfile
from io import StringIO
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.management import CommandError, call_command
from django.test import SimpleTestCase, TestCase, override_settings
from rest_framework.test import APITestCase

from apps.cartographie.models import PointInteret
from apps.missions.models import Mission
from apps.referentiels.models import Grade
from apps.territoire.models import Commune, Region
from common.exceptions import custom_exception_handler
from common.tableur import FichierIllisible, lire_csv, lire_xlsx, reponse_csv, reponse_xlsx


class ErreurTests(SimpleTestCase):
    def test_erreur_interne_sans_detail_technique(self):
        with self.assertLogs("common.exceptions", "ERROR") as journal:
            r = custom_exception_handler(RuntimeError("motdepasse=secret"), {})
        self.assertEqual(r.status_code, 500)
        self.assertEqual(r.data, {"errors": {"detail": "Erreur interne du serveur"}})
        self.assertNotIn("secret", str(journal.output))


class TableurTests(SimpleTestCase):
    def test_lignes_vides_ignorees_et_numerotation_conservee(self):
        entetes, lignes = lire_csv("Nom;Âge\n\n;\nFictif;1\n".encode(), 10)
        self.assertEqual((entetes, lignes), (["Nom", "Âge"], [(4, ["Fictif", "1"])]))

    def test_fichiers_refuses(self):
        for contenu in (b"", b"a\n1\n2\n3\n", b"a\n" + b"x" * 200_000, b"a\x00b"):
            with self.subTest(contenu[:10]), self.assertRaises(FichierIllisible):
                lire_csv(contenu, 2)
        with self.assertRaises(FichierIllisible):
            lire_xlsx(b"PK pas un classeur", 2)

    def test_aller_retour(self):
        """Ce qui est exporté se réimporte à l'identique, formules neutralisées comprises."""
        lignes = [["=1+1", "Été; « fictif »"], ["-5", "deux\nlignes"]]
        for ecrire, lire in ((reponse_csv, lire_csv), (reponse_xlsx, lire_xlsx)):
            with self.subTest(ecrire.__name__):
                contenu = ecrire("x", ["A", "B"], lignes).content
                self.assertEqual([c[:2] for _, c in lire(contenu, 10)[1]], lignes)


class ExportTests(APITestCase):
    def test_trop_de_lignes(self):
        self.client.force_authenticate(User.objects.create_superuser("fictif"))
        for i in range(3):
            PointInteret.objects.create(nom=f"Site {i}", categorie="social", source="Test")
        with patch("common.exports.EXPORT_MAX", 2):
            self.assertEqual(self.client.get("/api/maps/pois/export/").status_code, 400)
        self.assertEqual(self.client.get("/api/maps/pois/export/").status_code, 200)


class CommandeTests(TestCase):
    def lancer(self, *args):
        sortie, erreurs = StringIO(), StringIO()
        call_command(*args, stdout=sortie, stderr=erreurs)
        return sortie.getvalue(), erreurs.getvalue()

    def test_referentiels_rejouables(self):
        self.lancer("importer_territoire")
        self.lancer("importer_referentiels")
        nombres = Region.objects.count(), Commune.objects.count(), Grade.objects.count()
        self.assertTrue(all(nombres))
        self.assertIn("0 commune(s)", self.lancer("importer_territoire")[0])
        self.assertIn("0 entrée(s)", self.lancer("importer_referentiels")[0])
        self.assertEqual(
            nombres, (Region.objects.count(), Commune.objects.count(), Grade.objects.count())
        )

    def test_missions_de_demonstration(self):
        self.lancer("importer_territoire")
        self.lancer("importer_referentiels")
        User.objects.create_superuser("jury")
        with self.assertRaises(CommandError):
            self.lancer("seed_missions_demo", "jury")  # base qui n'est pas une démonstration
        with tempfile.TemporaryDirectory() as dossier:
            with override_settings(DATA_ORIGIN="demo", DOCUMENTS_ROOT=dossier):
                with self.assertRaises(CommandError):
                    self.lancer("seed_missions_demo", "inconnu")
                self.assertIn("5 mission(s)", self.lancer("seed_missions_demo", "jury")[0])
                self.assertIn("0 mission(s)", self.lancer("seed_missions_demo", "jury")[0])
        missions = Mission.objects.all()
        self.assertEqual(
            {m.statut for m in missions},
            {"planifiee", "en_attente_validation", "validee", "en_cours", "suspendue"},
        )
        self.assertTrue(all(m.intitule.startswith("[FICTIF]") for m in missions))

    def test_importer_poi(self):
        with tempfile.TemporaryDirectory() as dossier:
            fichier = Path(dossier, "poi.geojson")
            for contenu in ("{", "{}", '{"features": [{}]}'):
                fichier.write_text(contenu, encoding="utf-8")
                with self.subTest(contenu), self.assertRaises(CommandError):
                    self.lancer("importer_poi", fichier)
            poi = {
                "type": "Feature",
                "id": "fictif-1",
                "geometry": {"type": "Point", "coordinates": [-9.5, 30.4]},
                "properties": {
                    "nom": "Site fictif",
                    "categorie": "social",
                    "source": "Test",
                    "region": "Région absente",
                },
            }
            fichier.write_text(json.dumps({"features": [poi]}), encoding="utf-8")
            sortie, erreurs = self.lancer("importer_poi", fichier)
            self.assertIn("1 POI", sortie)
            self.assertIn("Région absente", erreurs)
            self.assertIn("0 POI ajouté(s), 1 déjà", self.lancer("importer_poi", fichier)[0])
