"""Connexion, jetons, limites et protection des secrets. Données fictives uniquement."""

import logging

from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIClient, APITestCase

from apps.accounts.models import Habilitation
from apps.audit.models import AuditEntry
from apps.structures.models import StructureFA

JETON, RENOUVELER, SORTIR = "/api/auth/token/", "/api/auth/token/refresh/", "/api/auth/logout/"
SECRET = "Fictif-Secret-2026"


# Hachage rapide : ces tests se connectent des dizaines de fois.
@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class SecuriteTestCase(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user("compte.fictif", password=SECRET)

    def connecter(self, mot_de_passe=SECRET, nom="compte.fictif", **entetes):
        return self.client.post(JETON, {"username": nom, "password": mot_de_passe}, **entetes)

    def renouveler(self, jeton):
        return self.client.post(RENOUVELER, {"refresh": jeton})

    def me(self, acces):
        return APIClient().get("/api/users/me/", HTTP_AUTHORIZATION=f"Bearer {acces}").status_code


class JetonTests(SecuriteTestCase):
    def test_rotation_et_deconnexion(self):
        premier = self.connecter().data
        self.assertEqual(self.me(premier["access"]), 200)
        second = self.renouveler(premier["refresh"]).data
        self.assertEqual(self.renouveler(premier["refresh"]).status_code, 401)
        self.assertEqual(self.client.post(SORTIR, {"refresh": second["refresh"]}).status_code, 200)
        self.assertEqual(self.renouveler(second["refresh"]).status_code, 401)

    def test_mot_de_passe_change_ou_compte_desactive(self):
        jetons = self.connecter().data
        self.user.set_password("Fictif-Autre-2026")
        self.user.save()
        self.assertEqual(self.me(jetons["access"]), 401)
        self.assertEqual(self.renouveler(jetons["refresh"]).status_code, 401)
        jetons = self.connecter("Fictif-Autre-2026").data
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.me(jetons["access"]), 401)
        self.assertEqual(self.renouveler(jetons["refresh"]).status_code, 401)
        self.assertEqual(self.connecter("Fictif-Autre-2026").status_code, 401)

    def test_jeton_falsifie(self):
        jetons = self.connecter().data
        self.assertEqual(self.me(jetons["access"][:-4] + "AAAA"), 401)
        self.assertEqual(self.me(jetons["refresh"]), 401)
        self.assertEqual(self.renouveler(jetons["access"]).status_code, 401)


class LimiteTests(SecuriteTestCase):
    def test_par_adresse_sans_contournement_par_entete(self):
        codes = [
            self.connecter("faux", f"nom{i}", HTTP_X_FORWARDED_FOR=f"10.0.0.{i}").status_code
            for i in range(13)
        ]
        self.assertEqual(codes, [401] * 12 + [429])

    def test_par_compte_depuis_plusieurs_adresses(self):
        codes = [
            self.connecter("faux", REMOTE_ADDR=f"10.0.{i}.1").status_code for i in range(31)
        ]
        self.assertEqual(codes, [401] * 30 + [429])

    def test_django_admin_partage_la_limite(self):
        for _ in range(12):
            self.connecter("faux")
        r = self.client.post("/admin/login/", {"username": "autre", "password": "x"})
        self.assertEqual(r.status_code, 429)
        self.assertIn("Retry-After", r)
        self.assertEqual(self.client.get("/admin/login/").status_code, 200)

    def test_export(self):
        self.client.force_authenticate(self.user)
        codes = [self.client.get("/api/maps/pois/export/").status_code for _ in range(21)]
        self.assertEqual(codes, [200] * 20 + [429])


class JournalTests(SecuriteTestCase):
    def test_connexion_echec_et_deconnexion(self):
        jetons = self.connecter().data
        self.connecter("faux")
        self.connecter("faux", SECRET)  # Mot de passe saisi à la place du nom.
        self.client.post(SORTIR, {"refresh": jetons["refresh"]})
        lignes = AuditEntry.objects.order_by("pk")
        self.assertEqual(
            [(t.action, t.resultat, t.actor_id) for t in lignes],
            [
                ("connexion", "succes", self.user.pk),
                ("connexion", "refus", self.user.pk),
                ("connexion", "refus", 0),
                ("deconnexion", "succes", self.user.pk),
            ],
        )
        self.assertNotIn(SECRET, str(list(lignes.values())))
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.last_login)

    def test_connexion_django_admin(self):
        self.user.is_staff = True
        self.user.save()
        self.client.post("/admin/login/", {"username": "compte.fictif", "password": SECRET})
        self.assertEqual(AuditEntry.objects.get().action, "connexion")

    def test_deconnexion_django_admin(self):
        admin = User.objects.create_superuser("admin.fictif", password=SECRET)
        self.client.post("/admin/login/", {"username": admin.username, "password": SECRET})
        self.client.post("/admin/logout/")
        self.assertEqual(
            list(
                AuditEntry.objects.filter(actor_id=admin.pk, objet_type="session")
                .order_by("pk")
                .values_list("action", flat=True)
            ),
            ["connexion", "deconnexion"],
        )

    def test_nom_illisible_et_adresse_invalide(self):
        r = self.client.post(JETON, {"username": ["a"], "password": SECRET}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.connecter(REMOTE_ADDR="inconnue").status_code, 200)
        self.assertIsNone(AuditEntry.objects.latest("pk").adresse_ip)

    def test_echec_hors_requete(self):
        self.assertIsNone(authenticate(username="compte.fictif", password="faux"))
        self.assertFalse(AuditEntry.objects.exists())

    def test_aucun_secret_dans_les_logs(self):
        with self.assertLogs(level=logging.DEBUG) as sortie:
            jetons = self.connecter().data
            self.connecter("faux-" + SECRET)
            self.renouveler(jetons["refresh"] + "x")
        texte = "\n".join(sortie.output)
        for secret in (SECRET, jetons["access"], jetons["refresh"]):
            self.assertNotIn(secret, texte)


class CompteTests(SecuriteTestCase):
    def setUp(self):
        super().setUp()
        self.user.profile.role = "admin"
        self.user.profile.save()
        self.client.force_authenticate(self.user)

    def test_superutilisateur_protege(self):
        chef = User.objects.create_superuser("super.fictif")
        url = f"/api/users/{chef.pk}/"
        self.assertEqual(self.client.patch(url, {"is_active": False}).status_code, 403)
        self.assertEqual(self.client.delete(url).status_code, 403)

    def test_pas_d_elevation_par_l_api(self):
        r = self.client.patch(
            f"/api/users/{self.user.pk}/", {"is_superuser": True, "is_staff": True}
        )
        self.assertEqual(r.status_code, 200)
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_superuser or self.user.is_staff)

    def test_son_propre_compte(self):
        url = f"/api/users/{self.user.pk}/"
        self.assertEqual(self.client.patch(url, {"is_active": False}).status_code, 400)
        self.assertEqual(self.client.patch(url, {"role": "user"}).status_code, 400)
        self.assertEqual(self.client.delete(url).status_code, 409)
        self.assertEqual(self.client.patch(url, {"first_name": "Prénom"}).status_code, 200)

    def test_suppression_d_un_element_utilise(self):
        structure = StructureFA.objects.create(name="Fictive")
        autre = User.objects.create_user("autre.fictif")
        Habilitation.objects.create(
            user=autre, role="lecteur", structure=structure, accorde_par=self.user
        )
        for url in (f"/api/users/{autre.pk}/", f"/api/teams/{structure.pk}/"):
            self.assertEqual(self.client.delete(url).status_code, 409)

    def test_caractere_nul_refuse(self):
        self.assertEqual(self.client.get("/api/teams/", {"type": "\x00"}).status_code, 400)


class HabilitationAdminTests(SecuriteTestCase):
    def test_auteur_de_l_habilitation(self):
        """`accorde_par` vient de la session, jamais du formulaire."""
        admin = User.objects.create_superuser("admin.fictif")
        self.client.force_login(admin)
        structure = StructureFA.objects.create(name="Unité fictive", latitude=30.4, longitude=-9.5)
        r = self.client.post(
            "/admin/accounts/habilitation/add/",
            {
                "user": self.user.pk,
                "structure": structure.pk,
                "role": "lecteur",
                "date_debut": "2026-01-01",
                "accorde_par": self.user.pk,
            },
        )
        self.assertEqual(r.status_code, 302, r.content[:3000])
        self.assertEqual(Habilitation.objects.get(user=self.user).accorde_par, admin)


class ReglagesTests(SimpleTestCase):
    def test_reglages(self):
        self.assertFalse(settings.CORS_ALLOW_ALL_ORIGINS)
        self.assertTrue(settings.SIMPLE_JWT["ROTATE_REFRESH_TOKENS"])
        self.assertTrue(settings.SIMPLE_JWT["BLACKLIST_AFTER_ROTATION"])
        self.assertNotIn(settings.STATIC_URL, str(settings.DOCUMENTS_ROOT))
