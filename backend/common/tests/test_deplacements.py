"""Déplacement d'un modèle : les droits accordés suivent, dans les deux sens."""

from django.apps import apps
from django.contrib.auth.models import Group, Permission
from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.test import TestCase

from common.deplacements import deplacer_type


class DeplacementTests(TestCase):
    def setUp(self):
        self.type = ContentType.objects.create(app_label="ancienne", model="equipe")
        self.droit = Permission.objects.create(
            content_type=self.type, codename="change_equipe", name="Fictif"
        )
        self.groupe = Group.objects.create(name="Groupe fictif")
        self.groupe.permissions.add(self.droit)
        self.operation = deplacer_type("ancienne.equipe", "nouvelle.structure")

    def etat(self):
        self.droit.refresh_from_db()
        t = ContentType.objects.get(pk=self.type.pk)
        return t.app_label, t.model, self.droit.codename

    def test_aller_et_retour(self):
        self.operation.code(apps, connection.schema_editor())
        self.assertEqual(self.etat(), ("nouvelle", "structure", "change_structure"))
        self.assertEqual(list(self.groupe.permissions.all()), [self.droit])
        self.operation.reverse_code(apps, connection.schema_editor())
        self.assertEqual(self.etat(), ("ancienne", "equipe", "change_equipe"))

    def test_type_vide_deja_cree_remplace(self):
        doublon = ContentType.objects.create(app_label="nouvelle", model="structure")
        self.operation.code(apps, connection.schema_editor())
        self.assertEqual(self.etat(), ("nouvelle", "structure", "change_structure"))
        self.assertFalse(ContentType.objects.filter(pk=doublon.pk).exists())

    def test_type_deja_utilise_conserve(self):
        doublon = ContentType.objects.create(app_label="nouvelle", model="structure")
        droit = Permission.objects.create(content_type=doublon, codename="view_structure", name="F")
        self.groupe.permissions.add(droit)
        self.operation.code(apps, connection.schema_editor())
        self.assertEqual(self.etat(), ("ancienne", "equipe", "change_equipe"))
