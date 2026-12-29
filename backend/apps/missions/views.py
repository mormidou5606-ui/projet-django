from datetime import datetime, time, timedelta

from django.contrib.gis.geos import Point
from django.db.models import Count, IntegerField, OuterRef, Prefetch, Subquery
from django.db.models.functions import Coalesce
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from apps.cartographie.models import GENERIQUES
from apps.documents import services as documents
from apps.referentiels.models import ArticleMateriel, Fonction, Grade, TypeMission
from apps.structures.models import StructureFA
from common.exports import exporter

from . import serializers as s
from .models import AffectationAgent, Mission
from .models.execution import EvenementMission, Transition
from .models.mission import Delegataire, Fondement
from .services import affectations, comptes_rendus, cycle
from .services import missions as service
from .services.droits import Droits

ELEMENTS = ("elements__grade", "elements__type_vehicule")
LISTE = ("type", "structure", "commune__province__region", "compte_rendu")
# Nombre d'agents affectés, sans leur identité.
AFFECTES = Coalesce(
    Subquery(
        AffectationAgent.objects.filter(mission=OuterRef("pk"))
        .order_by()
        .values("mission")
        .annotate(n=Count("pk"))
        .values("n"),
        output_field=IntegerField(),
    ),
    0,
)


class DroitsMixin:
    """Droits calculés une fois par requête."""

    @property
    def droits(self):
        if not hasattr(self, "_droits"):
            self._droits = Droits(self.request.user)
        return self._droits

    def valider(self, classe, **options):
        serializer = classe(data=self.request.data, **options)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    def journaliser(self, action, **details):
        """Précise la ligne du journal d'audit écrite par le middleware."""
        self.request._request.audit = {
            "action": action,
            "objet_type": "mission",
            "details": details,
        }


class MissionViewSet(DroitsMixin, viewsets.GenericViewSet):
    """Missions visibles selon les habilitations. Hors périmètre : 404."""

    queryset = Mission.objects.all()
    lookup_value_regex = r"\d+"
    throttle_scope = None
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ["reference", "intitule__unaccent"]
    ordering_fields = ["reference", "intitule", "debut_prevu", "fin_prevue", "statut", "priorite"]

    def get_queryset(self):
        missions = self.droits.missions("exporter" if self.action == "exporter" else None)
        if self.action in ("list", "statistiques", "exporter"):
            missions = missions.defer("commune__contour").select_related(*LISTE)
            if self.action != "list":
                return missions
            return missions.annotate(affectes=AFFECTES).prefetch_related(*ELEMENTS)
        return missions.select_related(
            *LISTE,
            "consultation_ministre",
            "compte_rendu__soumis_par",
            "compte_rendu__revu_par",
        ).prefetch_related(
            "besoins_vehicules__type",
            "besoins_materiels__article",
            *ELEMENTS,
            "affectations_agents__agent__grade",
            "affectations_agents__agent__structure",
            "affectations_agents__fonction",
            "affectations_vehicules__vehicule__type",
            "affectations_vehicules__vehicule__structure",
            "affectations_vehicules__vehicule__conducteur__grade",
            "allocations_materiel__article",
            "documents",
            "compte_rendu__incidents",
            "compte_rendu__documents",
            Prefetch("transitions", Transition.objects.select_related("acteur")),
            Prefetch("evenements", EvenementMission.objects.select_related("acteur")),
        )

    def _filtrer(self, missions):
        filtre = s.FiltreMissionSerializer(data=self.request.query_params)
        filtre.is_valid(raise_exception=True)
        f = filtre.validated_data
        missions = missions.filter(archivee_le__isnull=not f["archives"])
        for parametre, champ in (("type", "type__code"), ("status", "statut"), ("unit", "structure")):
            if parametre in f:
                missions = missions.filter(**{champ: f[parametre]})
        if "group" in f:
            missions = missions.filter(s.FILTRES_GROUPE[f["group"]])
        # Missions qui chevauchent l'intervalle, jours inclus.
        if "from" in f:
            missions = missions.filter(fin_prevue__gte=self._minuit(f["from"]))
        if "to" in f:
            missions = missions.filter(debut_prevu__lt=self._minuit(f["to"] + timedelta(days=1)))
        return missions

    @staticmethod
    def _minuit(jour):
        return timezone.make_aware(datetime.combine(jour, time.min))

    def _detail(self, pk, code=status.HTTP_200_OK):
        mission = self.get_queryset().filter(pk=pk).first()
        if mission is None:
            # L'écriture a réussi, mais elle a sorti la mission du périmètre de l'utilisateur.
            return Response(status=status.HTTP_204_NO_CONTENT)
        return Response(s.MissionSerializer(mission, context={"droits": self.droits}).data, code)

    # --- Mission -----------------------------------------------------------
    def list(self, request):
        missions = self._filtrer(self.filter_queryset(self.get_queryset()))
        page = self.paginate_queryset(missions)
        return self.get_paginated_response(s.MissionListeSerializer(page, many=True).data)

    def retrieve(self, request, pk=None):
        self.get_object()
        self.journaliser("lecture")
        return self._detail(pk)

    def get_object(self):
        """Contrôle d'existence et de périmètre, sans charger les relations."""
        return get_object_or_404(
            self.droits.missions()
            .select_related("commune__province")
            .defer("commune__contour"),
            pk=self.kwargs["pk"],
        )

    def _champs(self, **options):
        champs = self.valider(s.MissionSerializer, context={"droits": self.droits}, **options)
        if "latitude" in champs or "longitude" in champs:
            instance = options.get("instance")
            latitude = champs.pop("latitude", instance and instance.latitude)
            longitude = champs.pop("longitude", instance and instance.longitude)
            champs["position"] = (
                None if latitude is None else Point(longitude, latitude, srid=4326)
            )
        return {
            "vehicules": champs.pop("besoins_vehicules", None),
            "materiels": champs.pop("besoins_materiels", None),
            "elements": champs.pop("elements", None),
            "champs": champs,
            "droits": self.droits,
        }

    def create(self, request):
        mission = service.creer(**self._champs())
        self.journaliser("creation", reference=mission.reference)
        return self._detail(mission.pk, status.HTTP_201_CREATED)

    def partial_update(self, request, pk=None):
        version = self.valider(s.VersionSerializer).get("version")
        parametres = self._champs(instance=self.get_object(), partial=True)
        service.modifier(pk, version=version, **parametres)
        self.journaliser("modification")
        return self._detail(pk)

    def destroy(self, request, pk=None):
        reference = service.supprimer(pk, self.droits)
        self.journaliser("suppression", reference=reference)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False)
    def statistiques(self, request):
        missions = self.get_queryset().filter(archivee_le__isnull=True).select_related(None)
        return Response(
            missions.order_by().aggregate(
                total=Count("pk"), **{nom: Count("pk", filter=q) for nom, q in s.GROUPES.items()}
            )
        )

    @action(detail=False)
    def referentiels(self, request):
        """Listes du formulaire, et droits de l'utilisateur."""
        unites = self.droits.dans_perimetre(
            StructureFA.objects.filter(actif=True), "creer", champ="pk"
        )
        return Response(
            {
                # Les types retirés servent encore à afficher et à filtrer les anciennes missions.
                "types": TypeMission.objects.values(
                    "code", "libelle", "libelle_court", "base_a_confirmer", "actif"
                ),
                "vehicle_types": affectations.parc(self.droits),
                "grades": [
                    {"code": g.code, "libelle": g.libelle, "corps": g.get_corps_display(), "modele": g.modele_3d}
                    for g in Grade.objects.all()
                ],
                "modeles_generiques": [
                    {"modele": modele, "categorie": categorie, "libelle": libelle}
                    for modele, (categorie, libelle) in GENERIQUES.items()
                ],
                "functions": Fonction.objects.values_list("libelle", flat=True),
                "catalog": ArticleMateriel.objects.filter(actif=True).values(
                    "id", "designation", "categorie", "stock_total"
                ),
                "units": unites.values("id", "name", "type"),
                "fondements": [{"value": v, "label": n} for v, n in Fondement.choices],
                "delegates": [{"value": v, "label": n} for v, n in Delegataire.choices],
                "rights": self.droits.resume(),
            }
        )

    @action(detail=False, url_path="export", throttle_scope="export")
    def exporter(self, request):
        """Fichier CSV ou Excel, avec les filtres de la liste."""
        if not self.droits.total and not self.droits.structures("exporter"):
            raise PermissionDenied("Export réservé aux échelons de commandement.")
        return exporter(
            request,
            "mission",
            self._filtrer(self.filter_queryset(self.get_queryset())),
            [entete for entete, _ in s.COLONNES_EXPORT],
            s.lignes_export,
        )

    # --- Cycle de vie ------------------------------------------------------
    @action(detail=True, methods=["post"])
    def transitions(self, request, pk=None):
        d = self.valider(s.TransitionSerializer)
        cycle.changer_statut(pk, d["action"], d["reason"], self.droits, d.get("version"))
        self.journaliser("transition", transition=d["action"])
        return self._detail(pk)

    @action(detail=True, methods=["post"], url_path="consultation-ministre")
    def consultation(self, request, pk=None):
        service.consulter_ministre(pk, self.valider(s.ConsultationSerializer), self.droits)
        self.journaliser("consultation_ministre")
        return self._detail(pk, status.HTTP_201_CREATED)

    # --- Affectations ------------------------------------------------------
    @action(detail=True)
    def disponibilites(self, request, pk=None):
        mission = self.get_object()
        self.droits.exiger("affecter", mission)
        return Response(affectations.disponibilites(mission, self.droits))

    @action(detail=True, methods=["post"])
    def personnel(self, request, pk=None):
        d = self.valider(s.AffectationAgentsSerializer)
        lignes = [(e["agent_id"], e["role"]) for e in d["entries"]]
        affectations.affecter_agents(pk, lignes, self.droits, d.get("version"))
        self.journaliser("affectation", agents=[a for a, _ in lignes])
        return self._detail(pk)

    @action(detail=True, methods=["patch", "delete"], url_path=r"personnel/(?P<agent>\d+)")
    def agent(self, request, pk=None, agent=None):
        if request.method == "DELETE":
            affectations.retirer_agent(pk, agent, self.droits)
        else:
            role = self.valider(s.FonctionSerializer)["role"]
            affectations.changer_fonction(pk, agent, role, self.droits)
        self.journaliser("affectation", agents=[int(agent)])
        return self._detail(pk)

    @action(detail=True, methods=["post"])
    def vehicules(self, request, pk=None):
        d = self.valider(s.AffectationVehiculesSerializer)
        affectations.affecter_vehicules(pk, d["vehicle_ids"], self.droits, d.get("version"))
        self.journaliser("affectation", vehicules=d["vehicle_ids"])
        return self._detail(pk)

    @action(detail=True, methods=["delete"], url_path=r"vehicules/(?P<vehicule>\d+)")
    def vehicule(self, request, pk=None, vehicule=None):
        affectations.retirer_vehicule(pk, vehicule, self.droits)
        self.journaliser("affectation", vehicules=[int(vehicule)])
        return self._detail(pk)

    @action(detail=True, methods=["put", "delete"], url_path=r"materiel/(?P<article>\d+)")
    def materiel(self, request, pk=None, article=None):
        if request.method == "DELETE":
            affectations.retirer_materiel(pk, article, self.droits)
        else:
            d = self.valider(s.MaterielSerializer)
            affectations.allouer_materiel(
                pk, int(article), d["planned"], d["assigned"], d["condition"], self.droits
            )
        self.journaliser("affectation", articles=[int(article)])
        return self._detail(pk)

    # --- Compte rendu ------------------------------------------------------
    @action(detail=True, methods=["put"], url_path="compte-rendu")
    def compte_rendu(self, request, pk=None):
        soumission = request.query_params.get("submit") == "1"
        version = self.valider(s.VersionSerializer).get("version")
        champs = self.valider(s.CompteRenduSerializer)
        comptes_rendus.enregistrer(pk, champs, self.droits, soumission, version)
        self.journaliser("compte_rendu", soumission=soumission)
        return self._detail(pk)

    @action(detail=True, methods=["post"], url_path="compte-rendu/revue")
    def revue(self, request, pk=None):
        d = self.valider(s.RevueSerializer)
        comptes_rendus.examiner(pk, d["decision"], d["reason"], self.droits)
        self.journaliser("revue_compte_rendu", decision=d["decision"])
        return self._detail(pk)

    # --- Documents ---------------------------------------------------------
    @action(detail=True, methods=["post"], url_path="documents", parser_classes=[MultiPartParser])
    def documents(self, request, pk=None):
        d = self.valider(s.DepotSerializer)
        document = documents.deposer(pk, d["nature"], d["fichier"], self.droits)
        self.journaliser("depot_document", document=document.pk)
        return Response(s.DocumentSerializer(document).data, status.HTTP_201_CREATED)

    @action(detail=True, methods=["get", "delete"], url_path=r"documents/(?P<document>\d+)")
    def document(self, request, pk=None, document=None):
        if request.method == "DELETE":
            documents.retirer(pk, document, self.droits)
            self.journaliser("retrait_document", document=int(document))
            return Response(status=status.HTTP_204_NO_CONTENT)
        piece = documents.trouver(pk, document, self.droits)
        self.journaliser("telechargement", document=piece.pk)
        return FileResponse(
            piece.fichier.open("rb"),
            as_attachment=True,
            filename=piece.nom_original,
            content_type=piece.type_mime,
        )


class RessourceViewSet(DroitsMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    """Listes en lecture seule. L'écriture se fait dans Django Admin."""

    filter_backends = [SearchFilter]


class AgentViewSet(RessourceViewSet):
    serializer_class = s.AgentSerializer
    search_fields = ["matricule", "nom", "prenom"]

    def get_queryset(self):
        return affectations.agents_visibles(self.droits).filter(actif=True)


class VehiculeViewSet(RessourceViewSet):
    serializer_class = s.VehiculeSerializer
    search_fields = ["immatriculation", "marque"]

    def get_queryset(self):
        return affectations.vehicules_visibles(self.droits).filter(actif=True)
