"""Comptes, connexion JWT et droits communs aux API."""

from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase


class AuthTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user('admin', password='pass1234')

    def test_token_obtain(self):
        res = self.client.post('/api/auth/token/', {'username': 'admin', 'password': 'pass1234'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('access', res.data)
        self.assertIn('refresh', res.data)

    def test_token_wrong_password(self):
        res = self.client.post('/api/auth/token/', {'username': 'admin', 'password': 'wrong'})
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)


class EndpointTests(APITestCase):
    """Tous les endpoints exigent l'authentification."""

    def test_endpoints_require_auth(self):
        for url in ['/api/teams/', '/api/users/']:
            res = self.client.get(url)
            self.assertIn(res.status_code, (401, 403), f'{url} devrait exiger auth')


class UserPermissionsTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user('utilisateur', password='test1234')
        self.user.profile.role = 'user'
        self.user.profile.save(update_fields=['role'])
        self.client.force_authenticate(self.user)

    def test_user_can_read_but_not_write_operational_data(self):
        for url in ('/api/teams/', '/api/users/'):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, status.HTTP_200_OK)
                self.assertEqual(self.client.post(url, {}).status_code, status.HTTP_403_FORBIDDEN)


class UserTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user('u1', password='p', first_name='Test')
        self.client.force_authenticate(self.user)

    def test_me(self):
        res = self.client.get('/api/users/me/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['username'], 'u1')

    def test_users_list(self):
        res = self.client.get('/api/users/')
        self.assertEqual(res.status_code, 200)
