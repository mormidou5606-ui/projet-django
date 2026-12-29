"""Organisation des Forces Auxiliaires."""

from django.contrib.auth.models import User
from django.contrib.gis.db import models
from django.db.models import F, Q, Func, Value

from common.modeles import choix_ck


class Niveau(models.TextChoices):
    """Niveau hiérarchique (RG-12, art. 4 à 7, 14, 15, 17 et 18)."""

    INSPECTION = 'inspection', 'Inspection générale'
    COMMANDEMENT_REGIONAL = 'commandement_regional', 'Commandement régional'
    COMMANDEMENT_PROVINCIAL = 'commandement_provincial', 'Commandement provincial'
    UNITE = 'unite', 'Unité'
    GROUPEMENT = 'groupement', 'Groupement'
    SOUS_GROUPEMENT = 'sous_groupement', 'Sous-groupement'
    SECTION = 'section', 'Section'
    ANNEXE = 'annexe', 'Annexe'
    EQUIPE = 'equipe', 'Équipe'
    FORMATION_TEMPORAIRE = 'formation_temporaire', 'Formation temporaire'
    ECOLE = 'ecole', 'École'
    CENTRE_FORMATION = 'centre_formation', 'Centre de formation'


class StructureFA(models.Model):
    """Structure des Forces Auxiliaires : commandement, unité, école ou service."""

    TYPE_CHOICES = [
        ('inspection', 'Inspection Générale'),
        ('commandement_regional', 'Commandement régional'),
        ('commandement_provincial', 'Commandement provincial / préfectoral'),
        ('garde_territoriale', 'Garde territoriale'),
        ('unite_intervention', "Unité d'intervention générale"),
        ('unite_soutien', 'Unité de soutien'),
        ('ecole_formation', 'École / centre de formation'),
        ('autre', 'Autre'),
    ]
    STATUS_CHOICES = [
        ('disponible', 'Disponible'),
        ('en_mission', 'En mission'),
        ('indisponible', 'Indisponible'),
        ('a_confirmer', 'À confirmer'),
    ]

    name = models.CharField(max_length=200)
    type = models.CharField(max_length=30, choices=TYPE_CHOICES, default='autre')
    description = models.TextField(blank=True)
    specialization = models.CharField(max_length=200, blank=True, verbose_name='Spécialisation')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='disponible')
    members = models.ManyToManyField(User, related_name='teams', blank=True)
    contact_phone = models.CharField(max_length=30, blank=True)
    contact_email = models.EmailField(blank=True)
    address = models.CharField(max_length=300, blank=True)
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)
    capacity = models.PositiveIntegerField(default=0, verbose_name='Capacité (personnes)')
    equipment = models.TextField(blank=True, verbose_name='Matériel / Équipements')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # Référentiel « Structure » du module missions (MLD § 1.3).
    code = models.CharField(max_length=30, unique=True, null=True, blank=True)
    niveau = models.CharField(max_length=25, choices=Niveau, default=Niveau.UNITE)
    parent = models.ForeignKey('self', models.PROTECT, null=True, blank=True, related_name='enfants')
    region = models.ForeignKey('territoire.Region', models.PROTECT, null=True, blank=True, related_name='structures')
    province = models.ForeignKey('territoire.Province', models.PROTECT, null=True, blank=True, related_name='structures')
    responsable = models.ForeignKey('structures.Agent', models.SET_NULL, null=True, blank=True, related_name='structures_commandees')
    actif = models.BooleanField(default=True)
    # Calculée par PostgreSQL : latitude et longitude restent la seule source.
    position = models.GeneratedField(
        expression=Func(
            Func(F('longitude'), F('latitude'), function='ST_MakePoint'),
            Value(4326),
            function='ST_SetSRID',
        ),
        output_field=models.PointField(srid=4326),
        db_persist=True,
    )

    class Meta:
        # Nom d'origine, conservé avec les données.
        db_table = 'teams_rescueteam'
        verbose_name = 'structure FA'
        verbose_name_plural = 'structures FA'
        ordering = ['name']
        indexes = [models.Index(fields=['type', 'niveau'], name='structure_type_niveau_idx')]
        constraints = [
            # Pas de CHECK sur `type` : des lignes antérieures portent d'anciennes valeurs.
            choix_ck('structure_niveau_ck', 'niveau', Niveau),
            models.CheckConstraint(
                condition=Q(parent__isnull=True) | ~Q(parent=F('id')),
                name='structure_parent_ck',
            ),
        ]

    def __str__(self):
        return self.name
