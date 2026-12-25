# Maroc · Suivi civil des risques et incendies

**Prototype non officiel** consacré au contexte des Forces Auxiliaires marocaines. Le signe graphique représente un relief stylisé. Il ne constitue ni un emblème institutionnel ni une preuve d’habilitation.

Les pages /dashboard et /intelligence séparent les publications nationales des fiches internes. [Inventaire des sources et droits à vérifier](frontend/public/assets/sources-maroc.html).

L'interface est disponible en français, en arabe (avec prise en charge RTL) et en anglais.

## Navigation et registres

Avec Ctrl + K ou Cmd + K, chercher une page, puis utiliser les flèches et Entrée. Une étoile place la page en tête de liste. Dans les paramètres, choisir la page après connexion et réduire les animations. Ces préférences sont locales au navigateur.

Cliquer sur un en-tête pour passer du tri croissant au tri décroissant puis revenir à l’ordre initial. Le bouton d’actualisation indique l’heure du dernier chargement réussi. En cas de coupure, la dernière liste reste visible pour les mêmes filtres et se recharge à la reconnexion. Une modification nécessite une connexion.

## Monde 2D

Ouvrir /globe pour la carte mondiale plate, le relief ombré et la météo horaire. Cette adresse reste compatible avec les anciens favoris. Le rendu nécessite WebGL 2. L’atlas du Maroc reste disponible sur /carte.

## Atlas GeoAI

Dans Cartographie, ouvrir Calques pour mesurer ou comparer les images de végétation et GeoAI pour les synthèses régionales. Les données publiques de référence sont fournies dans le build. Les tests géographiques sont disponibles via npm.cmd --prefix frontend test. La route /parametres configure la langue, le thème, la densité et le fond de carte initial.

## Démonstration rapide sous Windows

Environnement testé avec Python 3.12, Django 6.1, Node 26 et PostgreSQL 18 avec PostGIS 3.7. Depuis la racine, avec les dépendances installées et le frontend construit, lancer la commande suivante.

~~~powershell
.\backend\.venv312\Scripts\python.exe .\backend\scripts\demo.py
~~~

Choisir un mot de passe temporaire d’au moins 12 caractères. Ouvrir l’adresse locale affichée et utiliser le compte **jury**. Fermer par Ctrl+C. Cette démonstration est indépendante de la base persistante.

Pour préparer une nouvelle machine, suivre [Installation](#installation-avec-une-base-persistante).

## Fonctionnalités

| Module | Fonctionnalités principales |
|---|---|
| Missions | Liste, filtres, création, fiche, personnel, logistique, compte rendu et historique. Droits selon les habilitations |
| Équipes | Membres, spécialisation, capacité, équipements, contact et disponibilité |
| Utilisateurs | Comptes Django, rôles administrateur/utilisateur et informations professionnelles |
| Carte | Vue 2D/3D, satellite et relief, suivi des missions, sites des Forces Auxiliaires, mesure et repères |
| Interface | Thème clair/sombre, repères temporels, météo estimée par ville et menus adaptatifs |

Les opérations de création, modification et suppression des données opérationnelles sont réservées
aux utilisateurs ayant le rôle `admin`. Les utilisateurs `user` peuvent consulter les données.

## Technologies

- **Backend** : Python 3.12, Django 6, Django REST Framework, Simple JWT, django-cors-headers
- **Frontend** : React 19, Vite 8, React Router 7, Axios, MapLibre GL, Three.js, React Leaflet et Lucide React
- **Base de données** : PostgreSQL 18, PostGIS 3.7 et GeoDjango. Les positions utilisent le système WGS 84 (SRID 4326).
- **Données cartographiques** : Esri World Imagery et OpenStreetMap
- **Services externes** : Open-Meteo pour la météo sur demande

## Structure du projet

```text
backend/
  config/          # Paramètres Django, routes, pagination, contrôles géographiques
  accounts/        # Utilisateurs, profils, rôles et journal d'audit
  teams/           # Unités et équipes
  missions/        # Missions : modèles, services, API et référentiels
  maps/            # Points d'intérêt : modèle, services, API et administration
  scripts/         # Démonstration et scripts ponctuels
  .env.example     # Modèle de configuration

frontend/
  src/missions/    # Gestion des missions
  src/world/       # Carte Monde 2D/3D et sites des Forces Auxiliaires
  src/pages/       # Pages de l'application
  src/components/  # Mise en page et composants communs

deploy/            # Configuration du serveur web (Caddy)
tools/             # Données cartographiques, installation de PostGIS et sauvegarde
```

## Installation avec une base persistante

Installation locale, sans Docker. Prérequis : Python 3.12, Node 26 et PostgreSQL 18. Les commandes PowerShell partent de la racine du projet.

### 1. PostgreSQL et PostGIS

Installer PostGIS depuis un PowerShell **administrateur**. Le script contrôle l'archive officielle, n'écrase aucun fichier et ne redémarre pas PostgreSQL.

```powershell
powershell -ExecutionPolicy Bypass -File tools\install_postgis.ps1
```

Créer ensuite la base :

```powershell
& "C:\Program Files\PostgreSQL\18\bin\createdb.exe" -U postgres gestion_catastrophes
```

### 2. Backend

```powershell
py -3.12 -m venv backend\.venv312
.\backend\.venv312\Scripts\python.exe -m pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
```

Renseigner ensuite `backend/.env` :

| Variable | Rôle |
|---|---|
| `DJANGO_SECRET_KEY` | Clé privée. Vide en développement, elle change à chaque redémarrage et déconnecte les utilisateurs. |
| `DJANGO_DEBUG` | `True` en local. Sans cette variable, le mode production s'applique et exige une clé forte et `DB_PASSWORD`. |
| `DJANGO_ALLOWED_HOSTS` | Hôtes autorisés, séparés par des virgules |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | Connexion PostgreSQL |
| `PG_BIN` | Dossier `bin` de PostgreSQL, où se trouvent les bibliothèques PostGIS |
| `GDAL_LIBRARY_PATH`, `GEOS_LIBRARY_PATH` | Facultatifs. Chemins des bibliothèques si elles ne sont pas dans `PG_BIN` |
| `DOCUMENTS_ROOT` | Dossier privé des pièces jointes. Par défaut `backend/var/documents` |
| `CORS_ALLOWED_ORIGINS` | Origines du frontend autorisées, séparées par des virgules |
| `DATA_ORIGIN` | `demo`, `real` ou `unverified` selon la provenance des données |

Le fichier `.env` est ignoré par Git. Ne jamais écrire de mot de passe réel dans `.env.example`.

```powershell
.\backend\.venv312\Scripts\python.exe backend\manage.py migrate
.\backend\.venv312\Scripts\python.exe backend\manage.py createsuperuser
.\backend\.venv312\Scripts\python.exe backend\manage.py importer_territoire
.\backend\.venv312\Scripts\python.exe backend\manage.py importer_referentiels
.\backend\.venv312\Scripts\python.exe backend\manage.py runserver
```

Créer enfin le compte PostgreSQL de l'application. Il n'est pas superutilisateur, et le script l'inscrit dans `backend/.env` à la place de `postgres`.

```powershell
Push-Location backend
.\.venv312\Scripts\python.exe manage.py shell -c "exec(open('scripts/compte_base.py', encoding='utf-8').read())"
Pop-Location
```

Le backend est alors disponible sur `http://localhost:8000`.

### 3. Frontend

Dans un autre terminal :

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run dev
```

Ouvrir `http://127.0.0.1:5173`. Vite redirige les appels commençant par `/api` vers `http://127.0.0.1:8000`. Pour un autre backend, définir `DJANGO_DEV_URL` avant de lancer Vite.

## API

Base API : `http://localhost:8000/api/`

| Ressource | URL |
|---|---|
| Connexion JWT | `/api/auth/token/` |
| Rafraîchissement JWT | `/api/auth/token/refresh/` |
| Déconnexion | `/api/auth/logout/` |
| Utilisateurs | `/api/users/` |
| Utilisateur courant | `/api/users/me/` |
| Équipes | `/api/teams/` |
| Connexion | `/api/auth/token/`, `/api/auth/token/refresh/`, `/api/auth/logout/` |
| Import et export | `/api/maps/pois/import/`, `/api/maps/pois/export/`, `/api/missions/export/` |
| Missions | `/api/missions/` |
| Points d'intérêt | `/api/maps/pois/`, `/api/maps/pois/geojson/` |
| Territoire (lecture) | `/api/maps/regions/`, `/api/maps/provinces/`, `/api/maps/communes/` |
| Administration Django | `http://localhost:8000/admin/` |

L'API utilise des jetons JWT avec le préfixe `Bearer`. Toutes les ressources
nécessitent une authentification.

## Routes frontend

- `/login` : authentification
- `/globe` : carte Monde 2D/3D, page d'accueil
- `/missions`, `/missions/nouvelle`, `/missions/:id` : gestion des missions
- `/equipes` : gestion des équipes
- `/utilisateurs` : gestion des utilisateurs
- `/parametres` : préférences et sécurité

## Fonds de carte et niveaux de détail

- **Satellite** : Esri World Imagery, niveau natif adaptatif 19 près de Casablanca,
  Rabat, Marrakech, Fès, Agadir, Tanger et Oujda, dans un rayon de 3 km ; niveau natif 18
  au nord de ~28,7°N et 17 dans le grand sud, selon la couverture réelle du fournisseur.
- **Plan** : tuiles OpenStreetMap jusqu'au niveau natif 19.

Le zoom d'affichage est limité à 19. Augmenter davantage ne fournit pas de
détail supplémentaire et peut afficher des tuiles indisponibles chez le fournisseur.

## Données de démonstration

Une base avec `DATA_ORIGIN=demo` n'affiche que des points d'intérêt fictifs. Les autres bases ne les affichent jamais.

Pour une démonstration, utiliser **scripts/demo.py**.

Pour ajouter uniquement les 21 entrées territoriales de la Zone Sud (19 provinces
et 2 préfectures) aux équipes de secours, depuis `backend/` :

```bash
python manage.py migrate teams
python manage.py sync_zone_sud_territorial_teams
```

Cette commande est idempotente et ne remplace pas les coordonnées, contacts ou
capacités existants. Les nouvelles entrées sont marquées « À confirmer » : le
découpage territorial ne confirme pas à lui seul la présence effective d'une
unité des Forces Auxiliaires. Le périmètre administratif est basé sur le
[décret n° 2-15-40](https://www.collectivites-territoriales.gov.ma/fr/node/2677).

`python manage.py structurer_zone_sud` va plus loin : elle relie ces entrées à leur province,
à un commandement régional et à une garde territoriale.

## Mise en production

Dans `backend/.env` : `DJANGO_DEBUG=False`, une clé d'au moins 50 caractères, `DJANGO_ALLOWED_HOSTS` et `CSRF_TRUSTED_ORIGINS` avec le nom du site, et `NUM_PROXIES=1`. Installer [Caddy](https://caddyserver.com/docs/install), qui gère le HTTPS. Puis, depuis la racine :

```powershell
npm.cmd --prefix frontend run build
Push-Location backend
.\.venv312\Scripts\python.exe manage.py migrate
.\.venv312\Scripts\python.exe manage.py createcachetable
.\.venv312\Scripts\python.exe manage.py collectstatic --noinput --clear
.\.venv312\Scripts\waitress-serve.exe --listen=127.0.0.1:8000 --trusted-proxy=127.0.0.1 --trusted-proxy-count=1 --trusted-proxy-headers="x-forwarded-for x-forwarded-proto" config.wsgi:application
```

Dans un second terminal, avec le nom du site :

```powershell
$env:SITE = "exemple.ma"
caddy run --config deploy\Caddyfile
```

Sauvegarde quotidienne de la base et des pièces jointes, avec suppression des jetons expirés :

```powershell
powershell -ExecutionPolicy Bypass -File tools\sauvegarde.ps1 -Planifier
```

Les 14 dernières sauvegardes restent dans `Sauvegardes\ForcesAuxiliaires`, dans le dossier de l'utilisateur. En garder aussi une copie sur un autre disque.

## Vérifications

```powershell
.\backend\.venv312\Scripts\python.exe backend\manage.py check
.\backend\.venv312\Scripts\python.exe backend\manage.py makemigrations --check --dry-run
.\backend\.venv312\Scripts\python.exe backend\manage.py test backend
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
```
