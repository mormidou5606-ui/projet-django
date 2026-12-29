"""Import et export des POI. Données fictives uniquement."""

import io
import json
import zipfile
from datetime import datetime

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from openpyxl import Workbook, load_workbook
from rest_framework.test import APITestCase

from apps.audit.models import AuditEntry
from apps.cartographie.models import PointInteret

from .test_services import carre, creer_poi, creer_territoire

URL = "/api/maps/pois/"
ENTETE = "Identifiant;Nom;Catégorie;Province;Latitude;Longitude;Source;Statut\n"
BONNE = "f-1;Site A;sante;Province fictive;32,5;-6,5;Test;a_verifier\n"


@override_settings(DATA_ORIGIN="unverified")
class EchangesTestCase(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user("admin.fictif")
        self.admin.profile.role = "admin"
        self.admin.profile.save()
        self.client.force_authenticate(self.admin)

    def envoyer(self, contenu, nom="sites.csv", **champs):
        if isinstance(contenu, str):
            contenu = contenu.encode()
        return self.client.post(
            URL + "import/",
            {"fichier": SimpleUploadedFile(nom, contenu), **champs},
            format="multipart",
        )

    def confirmer(self, contenu, nom="sites.csv", **champs):
        empreinte = self.envoyer(contenu, nom).data["empreinte"]
        return self.envoyer(contenu, nom, confirmer=True, empreinte=empreinte, **champs)

    def statuts(self, reponse):
        return [ligne["statut"] for ligne in reponse.data["lignes"]]


class ImportTests(EchangesTestCase):
    def setUp(self):
        super().setUp()
        self.region, self.province, self.commune = creer_territoire()
        self.commune.contour = carre(-7, 32)
        self.commune.save()

    def test_apercu_sans_ecriture_puis_import(self):
        r = self.envoyer(ENTETE + BONNE)
        self.assertEqual((r.status_code, r.data["valides"], r.data["importe"]), (200, 1, False))
        self.assertEqual(PointInteret.objects.count(), 0)
        r = self.confirmer(ENTETE + BONNE)
        self.assertEqual((r.status_code, r.data["crees"]), (201, 1))
        poi = PointInteret.objects.get(identifiant="f-1")
        self.assertEqual((poi.latitude, poi.longitude), (32.5, -6.5))
        self.assertEqual((poi.commune, poi.cree_par), (self.commune, self.admin))
        trace = AuditEntry.objects.get(action="import")
        self.assertEqual((trace.objet_type, trace.details["crees"]), ("poi", 1))

    def test_lignes_invalides_signalees_et_rien_n_est_importe(self):
        contenu = ENTETE + BONNE + (
            "f-2;;sante;;;;Test;\n"
            "f-3;Site C;inconnue;;;;Test;\n"
            "f-4;Site D;sante;Nulle part;;;Test;\n"
            "f-5;Site E;sante;;nan;-6;Test;\n"
            "f-6;Site F;sante;;32,5;;Test;\n"
            "f-7;Site G;sante;;48,8;2,3;Test;\n"
        )
        r = self.confirmer(contenu)
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.statuts(r), ["valide"] + ["invalide"] * 6)
        self.assertEqual(
            [next(iter(ligne["erreurs"])) for ligne in r.data["lignes"][1:]],
            ["nom", "categorie", "province", "latitude", "latitude", "position"],
        )
        self.assertEqual(r.data["lignes"][1]["ligne"], 3)
        self.assertEqual(PointInteret.objects.count(), 0)
        r = self.confirmer(contenu, ignorer_invalides=True)
        self.assertEqual((r.status_code, r.data["crees"]), (201, 1))

    def test_doublons_en_base_et_dans_le_fichier(self):
        existant = creer_poi(identifiant="f-1", nom="Ancien nom")
        r = self.confirmer(
            ENTETE + BONNE
            + "f-8;Site H;sante;;32,5;-6,5;Test;\n"
            + "f-8;Autre;sante;;32,6;-6,5;Test;\n"
            + "f-9;SITE H;sante;;32,5001;-6,5;Test;\n"
            + "f-10;Site H;sante;;32,6;-6,5;Test;\n"
        )
        self.assertEqual(self.statuts(r), ["doublon", "valide", "doublon", "doublon", "valide"])
        existant.refresh_from_db()
        self.assertEqual(existant.nom, "Ancien nom")
        self.assertEqual(PointInteret.objects.count(), 3)

    def test_fichier_change_apres_apercu(self):
        empreinte = self.envoyer(ENTETE + BONNE).data["empreinte"]
        r = self.envoyer(ENTETE + BONNE.replace("Site A", "Site Z"), confirmer=True, empreinte=empreinte)
        self.assertEqual(r.status_code, 409)
        self.assertEqual(self.envoyer(ENTETE + BONNE, confirmer=True).status_code, 409)
        self.assertEqual(PointInteret.objects.count(), 0)

    def test_encodages_et_separateurs(self):
        ligne = "nom,categorie,source\nSité,Établissements de santé,Test\n"
        for contenu in (
            ligne.encode("utf-8-sig"),
            ligne.encode("cp1252"),
            ligne.replace(",", "\t").encode(),
        ):
            r = self.envoyer(contenu)
            self.assertEqual((self.statuts(r), r.data["lignes"][0]["nom"]), (["valide"], "Sité"))

    def test_fichiers_refuses(self):
        bombe = io.BytesIO()
        with zipfile.ZipFile(bombe, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("x", b"0" * (51 * 1024 * 1024))
        entites = {"type": "FeatureCollection", "features": [{}]}
        for nom, contenu in (
            ("vide.csv", b""),
            ("entete.csv", ENTETE.encode()),
            ("site.exe", b"MZ"),
            ("sans_source.csv", b"nom;categorie\nA;sante\n"),
            ("double.csv", b"nom;Nom;categorie;source\nA;A;sante;T\n"),
            ("binaire.csv", b"nom\x00;categorie;source\n"),
            ("trop.csv", b"nom;categorie;source\n" + b"A;sante;T\n" * 1001),
            ("gros.csv", b"a" * (5 * 1024 * 1024 + 1)),
            ("faux.xlsx", b"nom;categorie;source\n"),
            ("bombe.xlsx", bombe.getvalue()),
            ("casse.geojson", b"{"),
            ("nan.geojson", b'{"type":"FeatureCollection","features":[NaN]}'),
            ("profond.geojson", b"[" * 200_000),
            ("feature.geojson", b'{"type":"Feature"}'),
            ("lambert.geojson", json.dumps({**entites, "crs": {"name": "EPSG:26191"}}).encode()),
        ):
            with self.subTest(nom=nom):
                r = self.envoyer(contenu, nom)
                self.assertEqual(r.status_code, 400)
                self.assertIn("fichier", r.data["errors"])

    def test_geojson_structure_projection_et_taille(self):
        for contenu in (
            {"type": "FeatureCollection"},
            {"type": "FeatureCollection", "features": {}},
            {"type": "FeatureCollection", "features": [], "crs": {"name": "EPSG:3857"}},
            {"type": "FeatureCollection", "features": [{}] * 1001},
        ):
            with self.subTest(str(contenu)[:60]):
                r = self.envoyer(json.dumps(contenu), "sites.geojson")
                self.assertEqual(r.status_code, 400, r.data)
        self.assertEqual(self.envoyer(ENTETE + BONNE * 1001).status_code, 400)
        self.assertEqual(PointInteret.objects.count(), 0)

    def test_date_et_coordonnees_illisibles(self):
        entete = ENTETE.strip() + ";Date vérification\n"
        for ligne in (
            BONNE.strip() + ";31/02/2026\n",
            BONNE.strip() + ";2026-02-31\n",
            BONNE.replace("32,5", "nord").strip() + ";\n",
            BONNE.replace("32,5", "95").strip() + ";\n",
            BONNE.replace("32,5", "").strip() + ";\n",
        ):
            with self.subTest(ligne):
                r = self.envoyer(entete + ligne)
                self.assertEqual((r.status_code, r.data["valides"]), (200, 0), r.data)

    def test_geojson_entites_mal_formees(self):
        p = {"nom": "A", "categorie": "sante", "source": "T"}
        entites = [
            {"id": "g-1", "properties": p, "geometry": {"type": "Point", "coordinates": [-6.5, 32.5]}},
            {"id": "g-2", "properties": p, "geometry": {"type": "LineString", "coordinates": [[1, 2]]}},
            {"id": "g-3", "properties": p, "geometry": {"type": "Point", "coordinates": [32.5, -6.5]}},
            {"id": "g-4", "properties": {**p, "nom": "A\x00"}, "geometry": None},
            None,
        ]
        r = self.envoyer(json.dumps({"type": "FeatureCollection", "features": entites}), "a.geojson")
        self.assertEqual(self.statuts(r), ["valide"] + ["invalide"] * 4)

    def test_droits(self):
        self.client.force_authenticate(User.objects.create_user("lecteur.fictif"))
        self.assertEqual(self.envoyer(ENTETE + BONNE).status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.envoyer(ENTETE + BONNE).status_code, 401)
        self.assertEqual(self.client.get(URL + "export/").status_code, 401)


class ExportTests(EchangesTestCase):
    def test_export_puis_reimport_identique(self):
        _, _, commune = creer_territoire()
        creer_poi(
            identifiant="e-1", nom="=1+1", commune=commune, latitude=32.5, longitude=-6.5,
            description="Ligne 1\nLigne ; 2", statut="verifie",
        )  # fmt: skip
        creer_poi(identifiant="e-2", nom="Sans position")
        champs = ("identifiant", "nom", "categorie", "region", "province", "commune", "position",
                  "description", "source", "statut", "date_verification")  # fmt: skip
        avant = list(PointInteret.objects.order_by("identifiant").values(*champs))
        for sortie in ("csv", "xlsx", "geojson"):
            with self.subTest(sortie=sortie):
                contenu = self.client.get(URL + "export/", {"sortie": sortie}).content
                PointInteret.objects.all().delete()
                r = self.confirmer(contenu, f"x.{sortie}")
                self.assertEqual((r.status_code, r.data["crees"]), (201, 2), r.data)
                self.assertEqual(
                    list(PointInteret.objects.order_by("identifiant").values(*champs)), avant
                )

    def test_formules_neutralisees(self):
        creer_poi(nom="=HYPERLINK(1)")
        csv = self.client.get(URL + "export/").content.decode("utf-8-sig")
        self.assertIn(";'=HYPERLINK(1);", csv)
        xlsx = self.client.get(URL + "export/", {"sortie": "xlsx"}).content
        self.assertEqual(load_workbook(io.BytesIO(xlsx)).active["B2"].data_type, "s")

    def test_filtres_droits_et_journal(self):
        creer_poi(nom="Alpha", categorie="sante")
        creer_poi(nom="Beta")
        self.client.force_authenticate(User.objects.create_user("lecteur.fictif"))
        r = self.client.get(URL + "export/", {"categorie": "sante"})
        self.assertEqual(r["Content-Type"], "text/csv; charset=utf-8")
        self.assertIn("Alpha", r.content.decode())
        self.assertNotIn("Beta", r.content.decode())
        trace = AuditEntry.objects.get(action="export")
        self.assertEqual(trace.details, {"lignes": 1, "filtres": {"categorie": "sante"}})
        self.assertEqual(self.client.get(URL + "export/", {"sortie": "pdf"}).status_code, 400)

    def test_dates_et_nombres_excel(self):
        classeur = Workbook()
        classeur.active.append(["nom", "categorie", "source", "latitude", "longitude", "statut", "date_verification"])
        classeur.active.append(["A", "sante", "T", 32.5, -6.5, "Vérifié", datetime(2026, 1, 2)])
        tampon = io.BytesIO()
        classeur.save(tampon)
        self.assertEqual(self.confirmer(tampon.getvalue(), "a.xlsx").status_code, 201)
        self.assertEqual(str(PointInteret.objects.get().date_verification), "2026-01-02")
