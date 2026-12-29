"""Règles des points d'intérêt. Données fictives, sauf le fichier public déjà sourcé."""

import json
from datetime import timedelta
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory

from django.contrib.auth.models import User
from django.contrib.gis.geos import MultiPolygon, Point, Polygon
from django.core.exceptions import ValidationError
from django.core.management import CommandError, call_command
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from django.utils import timezone

from apps.cartographie.models import PointInteret
from apps.cartographie.services import definir_actif, modifier
from apps.territoire.models import Commune, Province, Region


def creer_poi(user=None, **champs):
    valeurs = {"nom": "Site fictif", "categorie": "social", "source": "Test", **champs}
    return modifier(PointInteret(), valeurs, user)


def creer_territoire():
    region = Region.objects.create(code="ZZ-01", nom="Région fictive")
    province = Province.objects.create(code="ZZ.1", nom="Province fictive", region=region)
    return region, province, Commune.objects.create(nom="Commune fictive", province=province)


@override_settings(DATA_ORIGIN="unverified")
class ReglesPoiTests(TestCase):
    def test_rattachement_complete_depuis_la_commune(self):
        region, province, commune = creer_territoire()
        poi = creer_poi(commune=commune)
        self.assertEqual((poi.region, poi.province), (region, province))

    def test_rattachement_incoherent_refuse(self):
        _, _, commune = creer_territoire()
        autre_region = Region.objects.create(code="ZZ-02", nom="Autre région")
        autre = Province.objects.create(code="ZZ.2", nom="Autre", region=autre_region)
        with self.assertRaises(ValidationError):
            creer_poi(commune=commune, province=autre)
        with self.assertRaises(ValidationError):
            creer_poi(province=autre, region=commune.province.region)

    def test_position_hors_du_maroc_refusee(self):
        with self.assertRaises(ValidationError):
            creer_poi(latitude=48.0, longitude=2.0)

    def test_region_deduite_de_la_position(self):
        region = Region.objects.create(code="MA-05", nom="Région cinq")
        self.assertEqual(creer_poi(latitude=32.3, longitude=-6.0).region, region)

    def test_position_facultative(self):
        self.assertIsNone(creer_poi().position)

    def test_verification_datee_et_attribuee(self):
        user = User.objects.create_user("verificateur.fictif")
        poi = creer_poi(user)
        self.assertIsNone(poi.verifie_par)
        modifier(poi, {"statut": "verifie"}, user)
        self.assertEqual((poi.date_verification, poi.verifie_par), (timezone.localdate(), user))
        autre = User.objects.create_user("autre.fictif")
        modifier(poi, {"description": "Texte"}, autre)
        self.assertEqual((poi.verifie_par, poi.modifie_par), (user, autre))
        modifier(poi, {"statut": "a_verifier"}, user)
        self.assertEqual((poi.date_verification, poi.verifie_par), (None, None))

    def test_verification_future_refusee(self):
        demain = timezone.localdate() + timedelta(days=1)
        with self.assertRaises(ValidationError):
            creer_poi(statut="verifie", date_verification=demain)

    def test_archivage_conserve_la_ligne(self):
        poi = creer_poi()
        definir_actif(poi, False, None)
        self.assertFalse(PointInteret.objects.get(pk=poi.pk).actif)

    def test_contraintes_postgresql(self):
        base = {"nom": "X", "categorie": "social", "source": "Test"}
        for faute in (
            {"nom": "  "},
            {"source": " "},
            {"categorie": "inconnue"},
            {"statut": "inconnu"},
            {"statut": "verifie"},
        ):
            with self.subTest(faute=faute), self.assertRaises(IntegrityError), transaction.atomic():
                PointInteret.objects.create(**{**base, **faute})

    def test_index_spatial_present(self):
        from django.db import connection

        with connection.cursor() as c:
            c.execute(
                "SELECT indexdef FROM pg_indexes WHERE tablename = 'maps_pointinteret'"
            )
            self.assertTrue(any("USING gist" in i for (i,) in c.fetchall()))


class SeparationDemoTests(TestCase):
    def test_demo_et_reel_ne_se_melangent_pas(self):
        with override_settings(DATA_ORIGIN="unverified"):
            reel = creer_poi()
        with override_settings(DATA_ORIGIN="demo"):
            call_command("seed_poi_demo", stdout=StringIO())
            call_command("seed_poi_demo", stdout=StringIO())
            demo = PointInteret.objects.espace_courant()
            self.assertEqual(demo.count(), 4)
            self.assertNotIn(reel, demo)
            self.assertTrue(all(p.nom.startswith("[FICTIF]") for p in demo))
            with self.assertRaises(CommandError):
                call_command("importer_poi", "absent.geojson")
        with override_settings(DATA_ORIGIN="real"):
            self.assertEqual(list(PointInteret.objects.espace_courant()), [reel])
            with self.assertRaises(CommandError):
                call_command("seed_poi_demo")


@override_settings(DATA_ORIGIN="unverified")
class ImportTests(TestCase):
    def importer(self, *args):
        sortie, erreurs = StringIO(), StringIO()
        call_command("importer_poi", *args, stdout=sortie, stderr=erreurs)
        return sortie.getvalue(), erreurs.getvalue()

    def test_import_idempotent_et_non_destructif(self):
        call_command("importer_territoire", stdout=StringIO())
        call_command("importer_territoire", stdout=StringIO())
        self.assertEqual(
            [m.objects.count() for m in (Region, Province, Commune)], [12, 75, 1502]
        )
        commune = Commune.objects.exclude(contour=None).first()
        point = commune.contour.point_on_surface
        entites = [
            {"id": "a", "properties": {"nom": "Fictif A", "categorie": "sante", "source": "Test"},
             "geometry": {"type": "Point", "coordinates": [point.x, point.y]}},
            {"id": "b", "properties": {"nom": "Fictif B", "categorie": "social", "source": "Test"},
             "geometry": None},
        ]  # fmt: skip
        with TemporaryDirectory() as dossier:
            fichier = Path(dossier) / "poi.geojson"
            fichier.write_text(json.dumps({"features": entites}))
            self.assertIn("2 POI ajouté(s), 0 déjà présent(s)", self.importer(fichier)[0])
            self.assertFalse(PointInteret.objects.filter(statut="verifie").exists())
            poi = PointInteret.objects.exclude(position=None).get()
            self.assertEqual(poi.commune, commune)
            modifier(poi, {"nom": "Nom corrigé"})
            self.assertIn("0 POI ajouté(s), 2 déjà présent(s)", self.importer(fichier)[0])
        call_command("verifier_poi", stdout=StringIO())
        poi.refresh_from_db()
        self.assertEqual(poi.nom, "Nom corrigé")

    def test_entree_invalide_annule_tout(self):
        def entree(identifiant, categorie):
            proprietes = {"nom": "Fictif", "categorie": categorie, "source": "Test"}
            return {"id": identifiant, "properties": proprietes, "geometry": None}

        with TemporaryDirectory() as dossier:
            fichier = Path(dossier) / "poi.geojson"
            fichier.write_text(
                json.dumps({"features": [entree("a", "social"), entree("b", "inconnue")]})
            )
            with self.assertRaises(CommandError):
                self.importer(fichier)
        self.assertEqual(PointInteret.objects.count(), 0)

    def test_srid(self):
        poi = creer_poi(latitude=32.0, longitude=-6.0)
        poi.refresh_from_db()
        self.assertEqual(poi.position, Point(-6.0, 32.0, srid=4326))

    def test_projection_de_la_carte_admin(self):
        """La carte de Django Admin a besoin de la base PROJ."""
        x, y = Point(-6.0, 32.0, srid=4326).transform(3857, clone=True).coords
        self.assertEqual((round(x), round(y)), (-667917, 3763311))


def carre(ouest, sud, cote=1.0):
    p = Polygon.from_bbox((ouest, sud, ouest + cote, sud + cote))
    return MultiPolygon(p, srid=4326)


@override_settings(DATA_ORIGIN="unverified")
class CoherenceTerritorialeTests(TestCase):
    """Deux communes fictives carrées et voisines, dans deux régions."""

    @classmethod
    def setUpTestData(cls):
        cls.region, cls.province, cls.commune = creer_territoire()
        cls.commune.contour = carre(-7, 32)
        cls.commune.save()
        cls.region_b = Region.objects.create(code="ZZ-02", nom="Région B")
        cls.province_b = Province.objects.create(code="ZZ.2", nom="B", region=cls.region_b)
        cls.commune_b = Commune.objects.create(
            nom="Commune B", province=cls.province_b, contour=carre(-6, 32)
        )

    def test_territoire_deduit_de_la_position(self):
        poi = creer_poi(latitude=32.5, longitude=-6.5)
        self.assertEqual(
            (poi.commune, poi.province, poi.region), (self.commune, self.province, self.region)
        )

    def test_position_hors_du_territoire_refusee_a_chaque_niveau(self):
        for champ, valeur in (
            ("commune", self.commune_b),
            ("province", self.province_b),
            ("region", self.region_b),
        ):
            with self.subTest(champ=champ), self.assertRaises(ValidationError) as erreur:
                creer_poi(latitude=32.5, longitude=-6.5, **{champ: valeur})
            self.assertEqual(list(erreur.exception.message_dict), [champ])

    def test_tolerance_en_limite_de_commune(self):
        champs = {"latitude": 32.5, "commune": self.commune}
        self.assertEqual(creer_poi(longitude=-5.995, **champs).commune, self.commune)
        with self.assertRaises(ValidationError):
            creer_poi(longitude=-5.98, **champs)

    def test_deplacement_dans_une_autre_commune(self):
        poi = creer_poi(latitude=32.5, longitude=-6.5)
        with self.assertRaises(ValidationError):
            modifier(poi, {"longitude": -5.5})
        poi.refresh_from_db()
        modifier(
            poi,
            {
                "longitude": -5.5,
                "commune": self.commune_b,
                "province": self.province_b,
                "region": self.region_b,
            },
        )
        self.assertEqual(poi.commune, self.commune_b)

    def test_controle_impossible_sans_contour(self):
        Commune.objects.update(contour=None)
        self.assertEqual(
            creer_poi(latitude=32.5, longitude=-6.5, commune=self.commune_b).commune, self.commune_b
        )

    def test_commande_de_controle(self):
        poi = creer_poi(latitude=32.5, longitude=-6.5)
        sortie = StringIO()
        call_command("verifier_poi", stdout=sortie)
        self.assertIn("1 POI contrôlé(s), 0 incohérent(s)", sortie.getvalue())
        PointInteret.objects.filter(pk=poi.pk).update(position=Point(-5.5, 32.5, srid=4326))
        with self.assertRaises(CommandError):
            call_command("verifier_poi", stdout=StringIO(), stderr=StringIO())
        poi.refresh_from_db()
        self.assertEqual(poi.commune, self.commune)


@override_settings(DATA_ORIGIN="unverified")
class ReferentielReelTests(TestCase):
    """Découpage public fourni avec le projet."""

    def test_contours_coherents(self):
        sortie, erreurs = StringIO(), StringIO()
        call_command("importer_territoire", stdout=sortie, stderr=erreurs)
        self.assertEqual(erreurs.getvalue(), "")
        self.assertIn("Contours : 1502 ajouté(s).", sortie.getvalue())
        self.assertFalse(Commune.objects.filter(contour__isvalid=False).exists())
        sortie = StringIO()
        call_command("importer_territoire", stdout=sortie)
        self.assertIn("Contours : 0 ajouté(s).", sortie.getvalue())
