"""Services métier des équipes."""

from django.db import transaction

from apps.territoire.models import Province, Region
from common.modeles import cle_nom, cle_province

from .models import Niveau, StructureFA

TERRITORIES = [
    ('Souss-Massa', "Préfecture d'Agadir-Ida Ou Tanane", ()),
    ('Souss-Massa', "Préfecture d'Inezgane-Aït Melloul", ()),
    ('Souss-Massa', 'Province de Chtouka-Aït Baha', ()),
    ('Souss-Massa', 'Province de Taroudant', ()),
    ('Souss-Massa', 'Province de Tiznit', ()),
    ('Souss-Massa', 'Province de Tata', ()),
    ('Guelmim-Oued Noun', 'Province de Guelmim', ()),
    ('Guelmim-Oued Noun', 'Province de Assa-Zag', ()),
    ('Guelmim-Oued Noun', 'Province de Tan-Tan', ()),
    ('Guelmim-Oued Noun', 'Province de Sidi Ifni', ()),
    ('Laâyoune-Sakia El Hamra', 'Province de Laâyoune', ()),
    ('Laâyoune-Sakia El Hamra', 'Province de Boujdour', ()),
    ('Laâyoune-Sakia El Hamra', 'Province de Tarfaya', ()),
    ('Laâyoune-Sakia El Hamra', "Province d'Es-Semara", ('Province de Smara',)),
    ('Dakhla-Oued Ed-Dahab', "Province d'Oued Ed-Dahab", ()),
    ('Dakhla-Oued Ed-Dahab', "Province d'Aousserd", ()),
    ('Drâa-Tafilalet', "Province d'Errachidia", ()),
    ('Drâa-Tafilalet', "Province d'Ouarzazate", ()),
    ('Drâa-Tafilalet', 'Province de Midelt', ()),
    ('Drâa-Tafilalet', 'Province de Tinghir', ()),
    ('Drâa-Tafilalet', 'Province de Zagora', ()),
]

DESCRIPTION = (
    "Entrée de couverture territoriale basée sur le découpage administratif. "
    "La présence effective d'une unité des Forces Auxiliaires, sa disponibilité "
    "et ses coordonnées restent à confirmer."
)


class SynchronisationImpossible(Exception):
    pass


@transaction.atomic
def synchroniser_zone_sud():
    """Ajoute les commandements provinciaux manquants. Renvoie (créés, renommés)."""
    created = 0
    renamed = 0

    for region, territory, aliases in TERRITORIES:
        name = f'Commandement Provincial — {territory}'
        candidates = (name,) + tuple(
            f'Commandement Provincial — {alias}' for alias in aliases
        )
        matches = list(StructureFA.objects.filter(
            type='commandement_provincial',
            name__in=candidates,
        ))
        if len(matches) > 1:
            raise SynchronisationImpossible(
                f"Plusieurs équipes correspondent à {territory}; aucune modification effectuée."
            )
        if matches:
            team = matches[0]
            if team.name != name:
                team.name = name
                team.specialization = f'Zone Sud — {region}'
                team.save(update_fields=['name', 'specialization', 'updated_at'])
                renamed += 1
            continue

        StructureFA.objects.create(
            name=name,
            type='commandement_provincial',
            status='a_confirmer',
            description=DESCRIPTION,
            specialization=f'Zone Sud — {region}',
        )
        created += 1

    return created, renamed


DESCRIPTION_STRUCTURE = (
    "Structure déduite du Dahir n° 1.17.71 (art. 6, 14, 15 et 17) et du découpage "
    "administratif. Son implantation et ses moyens restent à confirmer."
)


def _completer(team, **champs):
    """Remplit les seuls champs vides : une saisie existante n'est jamais remplacée."""
    vides = {
        nom: valeur for nom, valeur in champs.items()
        if valeur is not None and getattr(team, f'{nom}_id') is None
    }
    for nom, valeur in vides.items():
        setattr(team, nom, valeur)
    if vides:
        team.save(update_fields=[*vides, 'updated_at'])
    return bool(vides)


@transaction.atomic
def structurer_zone_sud():
    """Relie chaque commandement provincial à sa province et à son commandement régional.

    Ajoute les commandements régionaux (art. 14) et l'unité de garde territoriale de
    chaque province (art. 17). Les unités d'intervention ne sont pas déduites : le Dahir
    ne dit pas où elles se trouvent. Renvoie (structures créées, commandements complétés).
    """
    provinces = {cle_province(p.nom): p for p in Province.objects.select_related('region')}
    regions = {cle_nom(r.nom): r for r in Region.objects.all()}
    crees = completes = 0

    def structure(name, type_, niveau, specialization, **rattachement):
        nonlocal crees
        team, cree = StructureFA.objects.get_or_create(
            name=name,
            type=type_,
            defaults={
                'niveau': niveau,
                'status': 'a_confirmer',
                'description': DESCRIPTION_STRUCTURE,
                'specialization': specialization,
                **rattachement,
            },
        )
        crees += cree
        if not cree:
            _completer(team, **rattachement)
        return team

    for nom_region, territoire, _ in TERRITORIES:
        region = regions.get(cle_nom(nom_region))
        province = provinces.get(cle_province(territoire))
        if region is None or province is None or province.region_id != region.pk:
            raise SynchronisationImpossible(
                f"{territoire} : province absente du référentiel. "
                "Lancer d'abord « importer_territoire »."
            )
        commandement = StructureFA.objects.filter(
            type='commandement_provincial', name=f'Commandement Provincial — {territoire}'
        ).first()
        if commandement is None:
            raise SynchronisationImpossible(f"{territoire} : commandement provincial absent.")

        zone = f'Zone Sud — {nom_region}'
        regional = structure(
            f'Commandement Régional — {nom_region}',
            'commandement_regional', Niveau.COMMANDEMENT_REGIONAL, zone, region=region,
        )
        completes += _completer(
            commandement, parent=regional, region=region, province=province
        )
        if commandement.niveau == Niveau.UNITE:
            commandement.niveau = Niveau.COMMANDEMENT_PROVINCIAL
            commandement.save(update_fields=['niveau', 'updated_at'])
        structure(
            f'Garde territoriale — {territoire}',
            'garde_territoriale', Niveau.UNITE, zone,
            parent=commandement, region=region, province=province,
        )
    return crees, completes
