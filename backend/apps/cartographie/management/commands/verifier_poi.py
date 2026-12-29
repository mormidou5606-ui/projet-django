from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Count

from apps.cartographie.models import PointInteret
from apps.territoire.models import Commune


class Command(BaseCommand):
    help = "Contrôle la cohérence géographique des POI, sans rien modifier."

    def handle(self, *args, **options):
        poi = PointInteret.objects.select_related("region", "province", "commune").defer(
            "commune__contour"
        )
        erreurs = 0
        for p in poi:
            try:
                p.full_clean()
            except ValidationError as erreur:
                erreurs += 1
                self.stderr.write(f"{p.identifiant} : {'; '.join(erreur.messages)}")
        superposes = (
            poi.filter(position__isnull=False, actif=True)
            .order_by()
            .values("position")
            .annotate(n=Count("pk"))
            .filter(n__gt=1)
            .count()
        )
        sans_contour = Commune.objects.filter(contour__isnull=True).count()
        self.stdout.write(
            f"{len(poi)} POI contrôlé(s), {erreurs} incohérent(s), "
            f"{poi.filter(position__isnull=True).count()} sans position, "
            f"{superposes} position(s) partagée(s) par plusieurs POI, "
            f"{sans_contour} commune(s) sans contour."
        )
        if erreurs:
            raise CommandError("Des POI sont incohérents.")
