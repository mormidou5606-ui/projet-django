"""Référentiels chargés par la commande `importer_referentiels`."""

from django.test import TestCase

from apps.missions.models import ArticleMateriel, Grade
from apps.missions.services.referentiels import importer_referentiels


class ReferentielsTests(TestCase):
    def test_quatorze_grades_de_l_article_27(self):
        importer_referentiels()
        self.assertEqual(importer_referentiels(), 0)
        corps = list(Grade.objects.values_list("corps", flat=True))
        self.assertEqual(
            corps,
            ["inspecteur_principal"] * 4
            + ["inspecteur"] * 3
            + ["assistant_principal"] * 2
            + ["assistant"] * 2
            + ["homme_de_rang"] * 3,
        )
        self.assertEqual(Grade.objects.first().equivalence_far, "Colonel")
        self.assertEqual(Grade.objects.last().libelle, "Mokhazni")
        # Modèles 3D : table de l'art. 28 ; l'agent en gilet pour les hommes de rang.
        self.assertFalse(Grade.objects.filter(modele_3d=None).exists())
        agents = Grade.objects.filter(modele_3d="agent").values_list("corps", flat=True)
        self.assertEqual(list(agents), ["homme_de_rang"] * 3)
        self.assertEqual(Grade.objects.get(code="ap_1").modele_3d, "adjudant_chef")
        self.assertFalse(Grade.objects.filter(modele_3d="colonel_major").exists())

    def test_import_ne_remplace_pas_le_stock_saisi(self):
        importer_referentiels()
        ArticleMateriel.objects.filter(designation="Radios portatives").update(stock_total=12)
        importer_referentiels()
        self.assertEqual(ArticleMateriel.objects.get(designation="Radios portatives").stock_total, 12)
