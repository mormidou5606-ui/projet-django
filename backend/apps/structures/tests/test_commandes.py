"""Commandes de gestion des équipes."""

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from apps.structures.models import StructureFA
from apps.territoire.models import Province
from apps.territoire.services import importer_territoire


class ZoneSudTerritorialTeamsCommandTests(TestCase):
    def test_command_adds_missing_entries_idempotently_and_normalizes_es_semara(self):
        StructureFA.objects.create(
            name='Commandement Provincial — Province de Smara',
            type='commandement_provincial',
        )

        call_command('sync_zone_sud_territorial_teams')
        call_command('sync_zone_sud_territorial_teams')

        teams = StructureFA.objects.filter(type='commandement_provincial')
        self.assertEqual(teams.count(), 21)
        self.assertFalse(teams.filter(name__contains='Province de Smara').exists())
        self.assertTrue(teams.filter(name="Commandement Provincial — Province d'Es-Semara").exists())
        new_team = teams.get(name='Commandement Provincial — Province de Midelt')
        self.assertEqual(new_team.status, 'a_confirmer')
        self.assertEqual(new_team.contact_phone, '')
        self.assertEqual(new_team.capacity, 0)


class StructurerZoneSudTests(TestCase):
    def test_refuse_sans_territoire_et_ne_laisse_rien(self):
        with self.assertRaises(CommandError):
            call_command('structurer_zone_sud')
        self.assertEqual(StructureFA.objects.count(), 0)

    def test_chaine_complete_idempotente_sans_ecraser(self):
        importer_territoire()
        agadir = Province.objects.get(nom__contains='Ida-Outanane')
        saisie = StructureFA.objects.create(
            name='Commandement Provincial — Province de Tata',
            type='commandement_provincial', province=agadir,
        )
        call_command('structurer_zone_sud')
        call_command('structurer_zone_sud')

        compte = {
            t: StructureFA.objects.filter(type=t).count()
            for t in ('commandement_regional', 'commandement_provincial', 'garde_territoriale')
        }
        self.assertEqual(compte, {
            'commandement_regional': 5, 'commandement_provincial': 21, 'garde_territoriale': 21,
        })
        garde = StructureFA.objects.get(name="Garde territoriale — Préfecture d'Agadir-Ida Ou Tanane")
        self.assertEqual(garde.province, agadir)
        self.assertEqual(garde.parent.province, agadir)
        self.assertEqual(garde.parent.parent.region, agadir.region)
        self.assertEqual((garde.status, garde.latitude, garde.capacity), ('a_confirmer', None, 0))
        saisie.refresh_from_db()
        self.assertEqual(saisie.province, agadir)
