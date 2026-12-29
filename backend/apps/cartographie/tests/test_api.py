from django.contrib.auth.models import User
from django.db import connection
from django.test import override_settings
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APITestCase

from apps.audit.models import AuditEntry
from apps.cartographie.models import PointInteret

from .test_services import creer_poi, creer_territoire

URL = "/api/maps/pois/"


@override_settings(DATA_ORIGIN="unverified")
class PoiApiTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user("admin.fictif")
        self.admin.profile.role = "admin"
        self.admin.profile.save()
        self.lecteur = User.objects.create_user("lecteur.fictif")
        self.client.force_authenticate(self.admin)

    def creer(self, **champs):
        corps = {"nom": "Site fictif", "categorie": "social", "source": "Test", **champs}
        return self.client.post(URL, corps, format="json")

    def test_authentification_obligatoire(self):
        self.client.force_authenticate(None)
        for chemin in ("pois", "pois/geojson", "regions", "provinces", "communes"):
            with self.subTest(chemin):
                self.assertEqual(self.client.get(f"/api/maps/{chemin}/").status_code, 401)

    def test_lecteur_ne_peut_rien_modifier(self):
        poi = creer_poi()
        self.client.force_authenticate(self.lecteur)
        self.assertEqual(self.client.get(URL).data["count"], 1)
        self.assertEqual(self.creer().status_code, 403)
        detail = f"{URL}{poi.pk}/"
        self.assertEqual(self.client.patch(detail, {"nom": "X"}).status_code, 403)
        self.assertEqual(self.client.delete(detail).status_code, 403)
        self.assertEqual(self.client.post(detail + "restaurer/").status_code, 403)

    def test_cycle_complet_et_audit(self):
        _, _, commune = creer_territoire()
        r = self.creer(latitude=32.0, longitude=-6.0, commune=commune.pk)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data["latitude"], r.data["longitude"]), (32.0, -6.0))
        self.assertEqual(r.data["region_nom"], "Région fictive")
        detail = f"{URL}{r.data['id']}/"

        r = self.client.patch(detail, {"latitude": 32.5, "statut": "verifie"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data["latitude"], r.data["longitude"]), (32.5, -6.0))
        self.assertIsNotNone(r.data["date_verification"])

        self.assertEqual(self.client.delete(detail).status_code, 204)
        self.assertEqual(self.client.get(URL).data["count"], 0)
        self.assertEqual(self.client.get(URL, {"archives": 1}).data["count"], 1)
        self.client.force_authenticate(self.lecteur)
        self.assertEqual(self.client.get(detail).status_code, 404)
        self.assertEqual(self.client.get(URL, {"archives": 1}).data["count"], 0)
        self.client.force_authenticate(self.admin)
        self.assertTrue(self.client.post(detail + "restaurer/").data["actif"])
        self.assertEqual(PointInteret.objects.count(), 1)

    def test_ecriture_par_jeton_journalisee(self):
        self.admin.set_password("motdepasse-fictif")
        self.admin.save()
        self.client.force_authenticate(None)
        acces = self.client.post(
            "/api/auth/token/", {"username": "admin.fictif", "password": "motdepasse-fictif"}
        ).data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {acces}")
        r = self.creer()
        self.assertEqual(r.status_code, 201, r.data)
        ligne = AuditEntry.objects.exclude(action="connexion").get()
        self.assertEqual((ligne.actor_id, ligne.target), (self.admin.pk, r.data["id"]))

    def test_saisies_invalides(self):
        _, province, _ = creer_territoire()
        autre = creer_poi(identifiant="deja-pris")
        for champs in (
            {"nom": ""},
            {"source": " "},
            {"categorie": "inconnue"},
            {"latitude": 32.0},
            {"latitude": 48.0, "longitude": 2.0},
            {"latitude": 95, "longitude": 0},
            {"source_url": "javascript:alert(1)"},
            {"source_url": "ftp://exemple.test/x"},
            {"identifiant": autre.identifiant},
            {"province": province.pk, "region": 999999},
            {"statut": "verifie", "date_verification": "2999-01-01"},
        ):
            with self.subTest(champs=champs):
                r = self.creer(**champs)
                self.assertEqual(r.status_code, 400, r.data)
                self.assertIn("errors", r.data)
        self.assertEqual(PointInteret.objects.count(), 1)

    def test_champs_proteges_ignores(self):
        r = self.creer(est_demo=True, actif=False)
        self.assertEqual((r.data["est_demo"], r.data["actif"]), (False, True))
        r = self.client.patch(f"{URL}{r.data['id']}/", {"identifiant": "autre"})
        self.assertEqual(r.status_code, 400)

    def test_filtres(self):
        region, province, commune = creer_territoire()
        creer_poi(nom="Alpha", commune=commune, latitude=32.0, longitude=-6.0)
        creer_poi(nom="Beta", categorie="sante", latitude=30.0, longitude=-8.0)
        creer_poi(nom="Gamma", categorie="formation")
        for params, attendus in (
            ({"region": region.pk}, ["Alpha"]),
            ({"province": province.pk}, ["Alpha"]),
            ({"commune": commune.pk}, ["Alpha"]),
            ({"categorie": ["sante", "formation"]}, ["Beta", "Gamma"]),
            ({"statut": "verifie"}, []),
            ({"search": "alp"}, ["Alpha"]),
            ({"bbox": "-7,31,-5,33"}, ["Alpha"]),
            ({"ordering": "-nom"}, ["Gamma", "Beta", "Alpha"]),
        ):
            with self.subTest(params=params):
                r = self.client.get(URL, params)
                self.assertEqual([p["nom"] for p in r.data["results"]], attendus)
        for params in ({"region": "abc"}, {"categorie": "x"}, {"bbox": "1,2"}, {"bbox": "5,5,1,1"}, {"bbox": "nan,0,1,1"}):
            with self.subTest(params=params):
                self.assertEqual(self.client.get(URL, params).status_code, 400)

    def test_geojson_et_nombre_de_requetes(self):
        _, _, commune = creer_territoire()
        for i in range(5):
            creer_poi(nom=f"Site {i}", commune=commune, latitude=32.0, longitude=-6.0)
        creer_poi(nom="Zone sans position")
        with self.assertNumQueries(1):
            r = self.client.get(URL + "geojson/")
        self.assertEqual(len(r.data["features"]), 6)
        premier = r.data["features"][0]
        self.assertEqual(premier["geometry"], {"type": "Point", "coordinates": [-6.0, 32.0]})
        self.assertEqual(premier["properties"]["commune"], "Commune fictive")
        self.assertIsNone(
            next(f for f in r.data["features"] if f["properties"]["nom"] == "Zone sans position")["geometry"]
        )

    def test_contour_jamais_charge_par_les_listes(self):
        _, _, commune = creer_territoire()
        poi = creer_poi(commune=commune)
        for url in (URL, URL + "geojson/", f"{URL}{poi.pk}/", "/api/maps/communes/", "/api/missions/"):
            with self.subTest(url=url), CaptureQueriesContext(connection) as requetes:
                self.assertEqual(self.client.get(url).status_code, 200)
                self.assertNotIn('"contour"', "".join(q["sql"] for q in requetes))

    def test_poi_de_demonstration_invisible(self):
        with override_settings(DATA_ORIGIN="demo"):
            poi = creer_poi()
        self.assertEqual(self.client.get(URL).data["count"], 0)
        self.assertEqual(self.client.get(f"{URL}{poi.pk}/").status_code, 404)

    def test_territoire_filtre(self):
        region, province, _ = creer_territoire()
        r = self.client.get("/api/maps/provinces/", {"region": region.pk})
        self.assertEqual(r.data["results"][0]["nom"], "Province fictive")
        self.assertEqual(self.client.get("/api/maps/communes/", {"province": province.pk}).data["count"], 1)
        self.assertEqual(self.client.post("/api/maps/regions/", {}).status_code, 405)


class PoiAdminTests(APITestCase):
    def test_creation_et_modification_dans_l_administration(self):
        user = User.objects.create_superuser("super.fictif", password="motdepasse-fictif")
        self.client.force_login(user)
        corps = {
            "identifiant": "fictif-admin", "nom": "Site fictif", "categorie": "social",
            "source": "Test", "statut": "verifie", "actif": "on",
            "position": "SRID=4326;POINT(-6 32)",
        }
        r = self.client.post("/admin/cartographie/pointinteret/add/", corps)
        self.assertEqual(r.status_code, 302, getattr(r, "context", None) and r.context["errors"])
        poi = PointInteret.objects.get()
        self.assertEqual((poi.cree_par, poi.verifie_par), (user, user))
        self.assertEqual((poi.longitude, poi.latitude), (-6, 32))
        page = f"/admin/cartographie/pointinteret/{poi.pk}/"
        self.assertEqual(self.client.get(page + "change/").status_code, 200)
        self.assertEqual(self.client.post(page + "delete/").status_code, 403)
