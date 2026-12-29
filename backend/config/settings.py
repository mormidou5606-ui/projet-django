"""
Django settings for config project.

FA Mission : planification et suivi des missions.
"""

import ctypes
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST_DIR = BASE_DIR.parent / "frontend" / "dist"

# Chargement minimal d'un fichier .env (sans dépendance externe)
env_file = BASE_DIR / ".env"
if env_file.exists():
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, _, value = line.partition("=")
            os.environ.setdefault(key.strip(), value.strip())

from datetime import timedelta
from django.core.exceptions import ImproperlyConfigured
from django.core.management.utils import get_random_secret_key

def env_list(name, default):
    return [v.strip() for v in os.getenv(name, default).split(",") if v.strip()]


# Sans configuration explicite, le mode production s'applique.
DEBUG = os.getenv("DJANGO_DEBUG", "False").lower() == "true"
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY") or (
    get_random_secret_key() if DEBUG else ""
)
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,[::1]")
DATA_ORIGIN = os.getenv("DATA_ORIGIN", "unverified")
if not DEBUG:
    if (
        len(SECRET_KEY) < 50
        or len(set(SECRET_KEY)) < 5
        or SECRET_KEY.startswith("django-insecure-")
        or "*" in ALLOWED_HOSTS
        or not os.getenv("DB_PASSWORD")
    ):
        raise ImproperlyConfigured(
            "Configurez DJANGO_SECRET_KEY, DJANGO_ALLOWED_HOSTS et DB_PASSWORD."
        )
    SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = SECURE_SSL_REDIRECT = True
    SECURE_HSTS_SECONDS = 31536000
# Nombre de proxys de confiance devant Django. À 0, X-Forwarded-For est ignoré : un client
# pourrait sinon changer d'adresse à chaque tentative et contourner les limites.
NUM_PROXIES = int(os.getenv("NUM_PROXIES", "0"))
if NUM_PROXIES:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS", "")
SESSION_COOKIE_AGE = 8 * 60 * 60  # Django Admin : même durée que le jeton de renouvellement.
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=5),
    "REFRESH_TOKEN_LIFETIME": timedelta(hours=8),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "CHECK_REVOKE_TOKEN": True,
    "UPDATE_LAST_LOGIN": True,
}

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.postgres",
    "django.contrib.gis",
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "apps.accounts",
    "apps.audit",
    "apps.territoire",
    "apps.referentiels",
    "apps.structures",
    "apps.missions",
    "apps.documents",
    "apps.cartographie",
    # Anciens noms de `structures` et `cartographie`, gardés pour leurs migrations.
    "apps.historique.teams",
    "apps.historique.maps",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "apps.audit.middleware.AuditMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [FRONTEND_DIST_DIR],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

# GeoDjango sous Windows : bibliothèques installées avec PostGIS (tools/install_postgis.ps1).
if os.name == "nt":
    PG_DIR = Path(os.getenv("PG_BIN", r"C:\Program Files\PostgreSQL\18\bin")).parent
    GDAL_LIBRARY_PATH = os.getenv("GDAL_LIBRARY_PATH", str(PG_DIR / "bin/libgdal-39.dll"))
    GEOS_LIBRARY_PATH = os.getenv("GEOS_LIBRARY_PATH", str(PG_DIR / "bin/libgeos_c.dll"))
    os.environ.setdefault("PROJ_LIB", str(PG_DIR / "share/contrib/postgis-3.7/proj"))
    os.environ.setdefault("GDAL_DATA", str(PG_DIR / "gdal-data"))
    # Ces bibliothèques lisent l'environnement par msvcrt, qui ignore les ajouts de Python.
    for name in ("PROJ_LIB", "GDAL_DATA"):
        ctypes.cdll.msvcrt._wputenv(f"{name}={os.environ[name]}")

DATABASES = {
    "default": {
        "ENGINE": "django.contrib.gis.db.backends.postgis",
        "NAME": os.environ.get("DB_NAME", "fa_mission"),
        "USER": os.environ.get("DB_USER", "postgres"),
        "PASSWORD": os.getenv("DB_PASSWORD", ""),
        "HOST": os.environ.get("DB_HOST", "localhost"),
        "PORT": os.environ.get("DB_PORT", "5432"),
        # Base modèle contenant PostGIS, que le compte de l'application ne peut pas installer.
        "TEST": {"TEMPLATE": os.getenv("DB_TEST_TEMPLATE") or None},
    }
}

if not DEBUG:
    # Commun à tous les processus, pour que les limites de débit s'additionnent.
    # Table créée par `manage.py createcachetable`.
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.db.DatabaseCache",
            "LOCATION": "cache_partage",
        }
    }

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"
    },
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "fr-fr"
TIME_ZONE = "Africa/Casablanca"
USE_I18N = True
USE_TZ = True

# Pièces jointes des missions : dossier privé, jamais servi directement.
DOCUMENTS_ROOT = Path(os.getenv("DOCUMENTS_ROOT") or BASE_DIR / "var" / "documents")

STATIC_URL = "/assets/"
STATIC_ROOT = BASE_DIR / "staticfiles"  # rempli par `collectstatic`, servi par Caddy
STATICFILES_DIRS = (
    [FRONTEND_DIST_DIR / "assets"] if (FRONTEND_DIST_DIR / "assets").is_dir() else []
)

REST_FRAMEWORK = {
    "DEFAULT_THROTTLE_RATES": {
        "login": "12/min",
        "login_compte": "30/hour",
        "refresh": "60/min",
        "analysis": "30/min",
        "import": "20/min",
        "export": "20/min",
        "user": "600/min",
    },
    # La limite « scoped » ne s'applique qu'aux vues qui déclarent `throttle_scope`.
    "DEFAULT_THROTTLE_CLASSES": (
        "rest_framework.throttling.UserRateThrottle",
        "rest_framework.throttling.ScopedRateThrottle",
    ),
    "NUM_PROXIES": NUM_PROXIES,
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
    "DEFAULT_PAGINATION_CLASS": "common.pagination.StandardPagination",
    "PAGE_SIZE": 20,
    "EXCEPTION_HANDLER": "common.exceptions.custom_exception_handler",
}

if not DEBUG:
    # Pas d'interface HTML navigable en production.
    REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"] = ("rest_framework.renderers.JSONRenderer",)

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {
        "console": {"class": "logging.StreamHandler"},
    },
    "loggers": {
        "django": {"handlers": ["console"], "level": "WARNING"},
        "config": {"handlers": ["console"], "level": "INFO", "propagate": False},
        "common": {"handlers": ["console"], "level": "INFO", "propagate": False},
        "apps": {"handlers": ["console"], "level": "INFO", "propagate": False},
    },
}

CORS_ALLOW_ALL_ORIGINS = False
CORS_URLS_REGEX = r"^/api/"
CORS_ALLOWED_ORIGINS = env_list(
    "CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
)

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
