# FA Mission · Planification et suivi des missions

**Prototype non officiel** consacré au contexte des Forces Auxiliaires marocaines. Le signe graphique représente un relief stylisé. Il ne constitue ni un emblème institutionnel ni une preuve d’habilitation.

[Inventaire des sources et droits à vérifier](frontend/public/assets/sources-maroc.html).

L'interface est disponible en français, en arabe (avec prise en charge RTL) et en anglais.

## Navigation et registres

Avec Ctrl + K ou Cmd + K, chercher une page, puis utiliser les flèches et Entrée. Une étoile place la page en tête de liste. Dans les paramètres, choisir la page après connexion et réduire les animations. Ces préférences sont locales au navigateur.

Cliquer sur un en-tête pour passer du tri croissant au tri décroissant puis revenir à l’ordre initial. Le bouton d’actualisation indique l’heure du dernier chargement réussi. En cas de coupure, la dernière liste reste visible pour les mêmes filtres et se recharge à la reconnexion. Une modification nécessite une connexion.

## Cartographie

Ouvrir /globe pour la carte du Maroc et le relief ombré. Le rendu nécessite WebGL 2.

Toutes les cartes sont centrées sur le Maroc : les pays voisins restent en retrait (satellite assombri, sans nom ni frontière), et le déplacement est limité à cette zone. Le tracé (`frontend/src/features/cartographie/data/voisins.geojson`) est produit par `tools/voisins.py`.

Fonds de carte : Plan (par défaut), Satellite et Relief. Google s'ajoute si une clé est configurée.

### Missions et unités responsables

Choisir une mission, dans le panneau ou sur la carte, centre la carte sur son unité responsable : son repère est mis en avant, les autres sont atténués, et une popup donne l'unité, la mission et son statut. Les zones de toutes les missions affichées sont teintées en transparence, sans sélection (case « Zones des missions ») ; choisir une mission renforce la sienne et atténue les autres. Elle se trace à la main dans le formulaire, étape « Localisation et unité », outil « Zone » : 3 à 100 points, à glisser pour les ajuster. Quatre outils : polygone, cercle, rectangle et tracé libre ; une mission a une seule zone, enregistrée comme une liste de points quel que soit l'outil. Sans tracé, un cercle indicatif entoure le lieu : 800 m, ou plus pour une surveillance ou une patrouille en cours. La couleur des repères, des badges et de cette zone est celle du statut. « Voir le lieu de mission » rejoint ensuite la mission et ses éléments 3D ; fermer la popup annule la sélection. Les missions viennent de `/api/missions/`, limitées aux habilitations de l'utilisateur, et la position des unités de `/api/teams/` : une unité sans coordonnées n'a pas de repère, et la carte se centre alors sur la mission.

### Saisie d'une mission

Le formulaire a trois étapes : informations générales, localisation et unité, planification et documents. Ce découpage est un choix de l'application, pas une obligation du dahir. Un clic sur la carte enregistre la position ; les coordonnées ne se saisissent pas à la main.

Les types proposés reprennent les missions citées par le dahir n° 1-17-71 : maintien de l'ordre et de la sécurité publics, assistance aux populations et autre mission confiée (art. 2), protection et garde (art. 24). Les libellés français sont des traductions de travail du texte arabe. Les anciens types sont désactivés : ils restent sur les missions qui les portent, et un administrateur peut les réactiver.

Priorité, fondement d'emploi, confidentialité, lieu, chef pressenti, effectif prévu et besoins logistiques ne sont plus saisis. Les valeurs déjà enregistrées sont conservées et l'API les accepte toujours. Sans elles, une mission est créée avec une priorité et une confidentialité normales, le commandement provincial comme fondement, la commune comme lieu, et sans plafond d'effectif. Le chef, le personnel, les véhicules et le matériel s'affectent sur la fiche de la mission.

### Groupe de mission (GM)

Les éléments posés sur la carte d'une mission sont réunis automatiquement en groupes, à l'enregistrement : deux éléments à 12 m au plus l'un de l'autre sont dans le même groupe, et un élément isolé rejoint le groupe le plus proche. Si tous sont isolés, ils forment un seul groupe. Chaque groupe reçoit un identifiant unique, commun à toutes les missions (GM-01, GM-02…), jamais réattribué ; il le garde tant qu'une partie de ses éléments n'est pas déplacée ou retirée. La fiche de la mission affiche un pictogramme identique pour tous, générique et non officiel, avec le nombre d'agents et de véhicules.

### Palette de la carte d'une mission

La palette du formulaire a trois catégories, avec une recherche :

- **Personnel** : les 14 grades de l'article 27 du dahir n° 1-17-71, par corps et dans l'ordre hiérarchique, lus depuis l'API. « Formes » place d'un clic un groupe d'agents du grade choisi (ligne, V, carré…) ; chaque agent devient ensuite un élément ordinaire. Un clic sur un élément ouvre une barre au-dessus de sa tête pour le tourner ou le retirer ; le glisser le déplace.
- **Véhicules** : les types dont un véhicule au moins est enregistré, inactifs s'il n'y a pas de modèle 3D ou aucun véhicule disponible dans le périmètre de l'utilisateur (détail au survol). « Fourgon FA » est un modèle sans type précis.
- **Zones** : les quatre outils de tracé.

Le modèle 3D d'un grade ou d'un type de véhicule se règle dans l'administration Django (champ « modèle 3D ») ; sans modèle, l'entrée est affichée mais inactive. Les correspondances initiales suivent la table de l'article 28, car les fichiers fournis portent les noms des grades des FAR. Mokaddem-chef, Mokaddem et Mokhazni utilisent l'agent en gilet (`agent.glb`). Il manque un modèle pour les six types de véhicule. Le fichier « Colonel Major » est importé mais n'est associé à aucun grade : il ne figure pas dans l'article 28.

Les fichiers des grades (`frontend/public/models/`) ne contiennent que les insignes, posés sur un corps commun chargé une seule fois. `bande_pantalon.glb` ajoute la bande noire du pantalon à partir de Lieutenant.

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
| Interface | Thème clair/sombre, repères temporels et menus adaptatifs |

Les opérations de création, modification et suppression des données opérationnelles sont réservées
aux utilisateurs ayant le rôle `admin`. Les utilisateurs `user` peuvent consulter les données.

## Technologies

- **Backend** : Python 3.12, Django 6, Django REST Framework, Simple JWT, django-cors-headers
- **Frontend** : React 19, Vite 8, React Router 7, Axios, MapLibre GL, Three.js, React Leaflet et Lucide React
- **Base de données** : PostgreSQL 18, PostGIS 3.7 et GeoDjango. Les positions utilisent le système WGS 84 (SRID 4326).
- **Données cartographiques** : Esri World Imagery et OpenStreetMap
- **Services externes** : Open-Meteo pour la recherche de lieux

## Structure du projet

```text
backend/
  config/               # Paramètres Django et routes
  common/               # Outils communs : erreurs, exports, tableur, pagination, géographie, déplacement de modèles
  apps/accounts/        # Comptes, profils, rôles, habilitations et connexion
  apps/structures/      # Structures des Forces Auxiliaires, agents et véhicules
  apps/referentiels/    # Grades, types et autres listes de référence
  apps/territoire/      # Régions, provinces et communes
  apps/missions/        # Missions : cycle de vie, affectations et comptes rendus
  apps/cartographie/    # Points d'intérêt et éléments posés sur la carte
  apps/documents/       # Pièces jointes privées
  apps/audit/           # Journal d'audit
  apps/historique/      # Migrations des anciennes applications teams et maps, à conserver
  scripts/              # Démonstration et scripts ponctuels
  .env.example          # Modèle de configuration

frontend/
  src/app/              # Routes et mise en page
  src/features/         # Un dossier par domaine : auth, missions, cartographie, structures, administration
  src/shared/           # Client API, session, composants, langues et styles communs
  e2e/                  # Parcours dans un vrai navigateur

deploy/                 # Configuration du serveur web (Caddy)
tools/                  # Données cartographiques, installation de PostGIS et sauvegarde
```

Dans une application Django, les règles métier sont dans `services`, les contrôles de saisie dans `validators`, les droits dans `permissions`, et l'API dans `serializers` et `views`. Dans une feature, on trouve selon les besoins `pages`, `components`, `hooks`, `layers`, `services`, `utils`, `data`, `styles` et `tests`.

Côté frontend, un import vers un autre domaine s'écrit `#shared/…` ou `#features/…`, avec l'extension du fichier. À l'intérieur d'un domaine, il est relatif.

Les tables PostgreSQL gardent leur nom d'origine (`db_table`), même quand le modèle a changé de nom ou d'application. Ne pas supprimer les migrations de `apps/historique`.

## Installation avec une base persistante

Installation locale, sans Docker. Prérequis : Python 3.12, Node 26 et PostgreSQL 18. Les commandes PowerShell partent de la racine du projet.

### 1. PostgreSQL et PostGIS

Installer PostGIS depuis un PowerShell **administrateur**. Le script contrôle l'archive officielle, n'écrase aucun fichier et ne redémarre pas PostgreSQL.

```powershell
powershell -ExecutionPolicy Bypass -File tools\install_postgis.ps1
```

Créer ensuite la base :

```powershell
& "C:\Program Files\PostgreSQL\18\bin\createdb.exe" -U postgres fa_mission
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
| Import et export | `/api/maps/pois/import/`, `/api/maps/pois/export/`, `/api/missions/export/` |
| Missions | `/api/missions/` |
| Points d'intérêt | `/api/maps/pois/`, `/api/maps/pois/geojson/` |
| Territoire (lecture) | `/api/maps/regions/`, `/api/maps/provinces/`, `/api/maps/communes/` |
| Administration Django | `http://localhost:8000/admin/` |

L'API utilise des jetons JWT avec le préfixe `Bearer`. Toutes les ressources
nécessitent une authentification.

## Routes frontend

- `/login` : authentification
- `/globe` : Cartographie (2D/3D), page d'accueil
- `/missions`, `/missions/nouvelle`, `/missions/:id` : gestion des missions
- `/equipes` : gestion des équipes
- `/utilisateurs` : gestion des utilisateurs
- `/parametres` : préférences et sécurité

## Fonds de carte et niveaux de détail

- **Plan** (fond par défaut, sur la carte principale et dans les missions) : carte vectorielle OpenFreeMap,
  données OpenStreetMap, sans clé ; bâtiments en 3D à partir du zoom 14. Les frontières et les noms de pays
  du fournisseur sont retirés : l'application trace les siennes.
- **Satellite** : Esri World Imagery, images natives jusqu'au zoom 18.
- **Relief** : OpenTopoMap, images natives jusqu'au zoom 15.

Le zoom d'affichage va jusqu'à 21. Au-delà du niveau natif, l'image est agrandie sans détail supplémentaire.

## Données de démonstration

Une base avec `DATA_ORIGIN=demo` n'affiche que des points d'intérêt fictifs. Les autres bases ne les affichent jamais.

Pour une démonstration, utiliser **scripts/demo.py**. Le script crée aussi trois unités et cinq missions fictives, une par statut ouvert (`seed_missions_demo`, refusé hors de `DATA_ORIGIN=demo`).

Pour ajouter uniquement les 21 entrées territoriales de la Zone Sud (19 provinces
et 2 préfectures) aux structures, depuis `backend/` :

```bash
python manage.py migrate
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
npm.cmd --prefix frontend run test:e2e
```

`test:e2e` ([frontend/e2e/](frontend/e2e/)) joue les parcours complets dans un vrai navigateur : connexion et permissions, cycle d'une mission, éléments 3D, comptes rendus, sites FA, imports et exports. La commande crée sa propre base PostgreSQL `e2e_…`, avec des données fictives, puis la supprime ; la base de travail et ses pièces jointes ne sont pas touchées. Elle utilise le Chromium de Playwright (`npx playwright-core install chromium`, dans `frontend/`), sinon Edge ou Chrome ; `E2E_BROWSER` peut indiquer un autre Chromium.
