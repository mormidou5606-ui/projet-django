"""API des équipes."""

from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from apps.structures.models import StructureFA


class APITestBase(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user('tester', password='test1234')
        self.user.profile.role = 'admin'
        self.user.profile.save(update_fields=['role'])
        self.client.force_authenticate(self.user)
        self.team = StructureFA.objects.create(name='Unité Test', type='unite_intervention')


class TeamTests(APITestBase):
    def test_create_team_with_status_to_confirm(self):
        response = self.client.post('/api/teams/', {
            'name': 'Commandement territorial à confirmer',
            'type': 'commandement_provincial',
            'status': 'a_confirmer',
        })
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data['status'], 'a_confirmer')
        self.assertEqual(response.data['status_display'], 'À confirmer')

    def test_team_members_m2m(self):
        member = User.objects.create_user('agent1', password='x')
        self.team.members.add(member)
        res = self.client.get(f'/api/teams/{self.team.id}/')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(any(m['username'] == 'agent1' for m in res.data.get('members', [])))

    def test_filtres(self):
        self.assertEqual(self.client.get("/api/teams/?status=zz").json()["count"], 0)
        self.assertEqual(self.client.get("/api/teams/?type=%00").status_code, 400)

    def test_team_outside_morocco_rejected(self):
        res = self.client.post('/api/teams/', {
            'name': 'Hors périmètre', 'type': 'unite_intervention',
            'latitude': 48.85, 'longitude': 2.35,
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
