"""Démonstration Windows sur PostgreSQL éphémère, indépendante de la base métier."""

import getpass
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
BIN = Path(os.getenv("PG_BIN", r"C:\Program Files\PostgreSQL\18\bin"))


def run(*args):
    subprocess.run(args, check=True, cwd=ROOT)


def available_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return str(sock.getsockname()[1])


def populate(password):
    import django

    django.setup()
    from django.contrib.auth.models import User
    from django.core.management import call_command
    from apps.structures.models import StructureFA

    from django.conf import settings

    if (
        settings.DATA_ORIGIN != "demo"
        or settings.DATABASES["default"]["USER"] != "demo"
    ):
        raise RuntimeError("Base de démonstration requise")
    User.objects.create_superuser("jury", password=password)
    StructureFA.objects.create(name="Équipe de simulation", capacity=10)
    call_command("seed_poi_demo")
    call_command("importer_territoire")
    call_command("importer_referentiels")
    call_command("seed_missions_demo", "jury")


def main():
    if (
        not (BIN / "initdb.exe").is_file()
        or not (ROOT.parent / "frontend/dist/index.html").is_file()
    ):
        sys.exit("Vérifiez PG_BIN et lancez npm run build dans frontend.")
    password = getpass.getpass(
        "Choisissez le mot de passe temporaire de jury (12 caractères minimum) : "
    )
    if len(password) < 12:
        sys.exit("Mot de passe trop court.")
    folder = Path(tempfile.mkdtemp(prefix="gci-demo-"))
    cluster = folder / "pg"
    secret = secrets.token_urlsafe(32)
    key = folder / "password"
    key.write_text(secret, encoding="ascii")
    port = available_port()
    os.environ.update(
        DJANGO_SETTINGS_MODULE="config.settings",
        DJANGO_DEBUG="True",
        DJANGO_SECRET_KEY=secrets.token_urlsafe(60),
        DATA_ORIGIN="demo",
        DOCUMENTS_ROOT=str(folder / "documents"),
        DJANGO_ALLOWED_HOSTS="127.0.0.1,localhost",
        DB_HOST="127.0.0.1",
        DB_PORT=port,
        DB_PASSWORD=secret,
        DB_USER="demo",
        DB_NAME="postgres",
    )
    run(
        BIN / "initdb.exe",
        "-D",
        cluster,
        "-U",
        "demo",
        "--pwfile=" + str(key),
        "-A",
        "scram-sha-256",
        "-E",
        "UTF8",
        "--locale=C",
    )
    key.unlink()
    run(
        BIN / "pg_ctl.exe",
        "-D",
        cluster,
        "-l",
        folder / "server.log",
        "-o",
        f"-p {port} -h 127.0.0.1",
        "start",
    )
    try:
        run(sys.executable, "manage.py", "migrate", "--noinput", "--verbosity", "0")
        populate(password)
        address = "127.0.0.1:" + available_port()
        print(
            "DÉMONSTRATION · compte jury · http://" + address + " · Ctrl+C pour fermer",
            flush=True,
        )
        run(sys.executable, "manage.py", "runserver", address, "--noreload")
    except KeyboardInterrupt:
        pass
    finally:
        run(BIN / "pg_ctl.exe", "-D", cluster, "-m", "fast", "stop")
        shutil.rmtree(folder)


if __name__ == "__main__":
    main()
