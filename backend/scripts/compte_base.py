"""Crée le compte PostgreSQL de l'application, sans droit de superutilisateur, et l'inscrit dans .env.

Usage, une seule fois, avec un superutilisateur dans .env :
    python manage.py shell -c "exec(open('scripts/compte_base.py', encoding='utf-8').read())"
"""

import secrets

from django.conf import settings
from django.db import connection
from psycopg import connect, sql

COMPTE = "gestion_app"
# Un compte ordinaire ne peut pas installer PostGIS : la base de test est copiée de ce modèle.
MODELE = "gestion_modele_postgis"
EXTENSIONS = ("postgis", "btree_gist", "pg_trgm", "unaccent")

base = connection.settings_dict
fichier = settings.BASE_DIR / ".env"
mot_de_passe = secrets.token_urlsafe(32)


def ouvrir(nom):
    return connect(
        dbname=nom, user=base["USER"], password=base["PASSWORD"], host=base["HOST"], port=base["PORT"], autocommit=True
    )


with ouvrir(base["NAME"]) as pg:
    if not pg.execute("SELECT rolsuper FROM pg_roles WHERE rolname = current_user").fetchone()[0]:
        raise SystemExit("Le compte de .env doit être superutilisateur pour cette opération.")
    if pg.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", [COMPTE]).fetchone():
        raise SystemExit(f"Le compte {COMPTE} existe déjà. Rien n'a été modifié.")
    if not pg.execute("SELECT 1 FROM pg_database WHERE datname = %s", [MODELE]).fetchone():
        pg.execute(sql.SQL("CREATE DATABASE {} TEMPLATE template0").format(sql.Identifier(MODELE)))
        with ouvrir(MODELE) as modele:
            for extension in EXTENSIONS:
                modele.execute(sql.SQL("CREATE EXTENSION {}").format(sql.Identifier(extension)))
        pg.execute(sql.SQL("ALTER DATABASE {} IS_TEMPLATE true").format(sql.Identifier(MODELE)))

    # Compte et propriétés changent ensemble, ou pas du tout.
    with pg.transaction():
        pg.execute(
            sql.SQL("CREATE ROLE {} LOGIN CREATEDB PASSWORD {}").format(sql.Identifier(COMPTE), sql.Literal(mot_de_passe))
        )
        pg.execute(
            sql.SQL("ALTER DATABASE {} OWNER TO {}").format(sql.Identifier(base["NAME"]), sql.Identifier(COMPTE))
        )
        tables = pg.execute(
            """SELECT c.relname FROM pg_class c
               WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
                 AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')"""
        ).fetchall()
        for (table,) in tables:
            pg.execute(sql.SQL("ALTER TABLE public.{} OWNER TO {}").format(sql.Identifier(table), sql.Identifier(COMPTE)))

nouveau = {"DB_USER": COMPTE, "DB_PASSWORD": mot_de_passe, "DB_TEST_TEMPLATE": MODELE}
lignes = [
    ligne
    for ligne in fichier.read_text(encoding="utf-8").splitlines()
    if ligne.partition("=")[0].strip() not in nouveau
]
fichier.write_text("\n".join(lignes + [f"{k}={v}" for k, v in nouveau.items()]) + "\n", encoding="utf-8")
print(f"Compte {COMPTE} créé, {len(tables)} tables transférées, .env mis à jour.")
