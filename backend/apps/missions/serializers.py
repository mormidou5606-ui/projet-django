"""Format d'échange du frontend (MLD § 11) : noms anglais côté API, français en base."""

from math import isfinite

from django.contrib.gis.geos import Point, Polygon
from django.db import models
from django.utils import timezone
from rest_framework import serializers

from apps.cartographie.models import ElementCarte, ModeleElement
from apps.documents.models import Document, NatureDocument
from apps.referentiels.models import ArticleMateriel, Fonction, Grade, TypeMission, TypeVehicule
from apps.structures.models import Agent, StructureFA, Vehicule
from apps.territoire.models import Commune
from common.geo import LocatedSerializer, locate
from common.modeles import cle_nom

from .models import CompteRendu, ConsultationMinistre, Incident, Mission
from .models.execution import ActionMission, NiveauIncident, Objectifs, StatutCompteRendu
from .models.mission import Confidentialite, Delegataire, EtatMateriel, Fondement, Priorite
from .models.mission import StatutMission as S
from .services import cycle
from .services.affectations import QUANTITE_MAX, nom_agent
from .services.commun import nom_utilisateur
from .services.droits import TOUS


class QuantitesField(serializers.Field):
    """Besoins en véhicules : {code du type: quantité de 0 à 50}."""

    default_error_messages = {
        "format": "Format attendu : un objet associant un type de véhicule à une quantité.",
        "type": "Type de véhicule inconnu : {code}.",
        "quantite": "Quantité de 0 à 50.",
    }

    def to_internal_value(self, data):
        if not isinstance(data, dict):
            self.fail("format")
        types = {t.code: t for t in TypeVehicule.objects.filter(code__in=data)}
        quantites = {}
        for code, valeur in data.items():
            if code not in types:
                self.fail("type", code=code)
            # Un champ vide du formulaire vaut zéro.
            valeur = 0 if valeur in ("", None) else valeur
            if isinstance(valeur, bool) or not str(valeur).isascii() or not str(valeur).isdigit():
                self.fail("quantite")
            if int(valeur) > 50:
                self.fail("quantite")
            quantites[types[code]] = int(valeur)
        return quantites

    def to_representation(self, besoins):
        return {b.type.code: b.quantite for b in besoins.all()}


class EquipementField(serializers.SlugRelatedField):
    def __init__(self, **kwargs):
        kwargs.setdefault("queryset", ArticleMateriel.objects.filter(actif=True))
        super().__init__(slug_field="designation", **kwargs)

    def to_representation(self, besoin):
        return besoin.article.designation


class ElementSerializer(LocatedSerializer):
    """Élément 3D de la carte de la mission. La liste envoyée remplace la précédente."""

    orientation = serializers.IntegerField(min_value=0, max_value=359, default=0)

    # Le modèle d'un grade ou d'un véhicule vient de l'administration, pas de la saisie.
    modele = serializers.ChoiceField(choices=ModeleElement.choices, required=False)
    grade = serializers.SlugRelatedField(
        slug_field="code", queryset=Grade.objects.all(), required=False, allow_null=True
    )
    vehicule = serializers.SlugRelatedField(
        source="type_vehicule", slug_field="code", queryset=TypeVehicule.objects.all(),
        required=False, allow_null=True,
    )  # fmt: skip
    nom = serializers.CharField(read_only=True)

    class Meta:
        model = ElementCarte
        fields = ["modele", "grade", "vehicule", "nom", "latitude", "longitude", "orientation"]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        grade, vehicule = attrs.get("grade"), attrs.get("type_vehicule")
        if grade and vehicule:
            raise serializers.ValidationError("Un élément est un grade ou un véhicule, pas les deux.")
        if grade or vehicule:
            attrs["modele"] = (grade or vehicule).modele_3d
            if not attrs["modele"]:
                raise serializers.ValidationError(
                    f"Aucun modèle 3D pour « {(grade or vehicule).libelle} »."
                )
        # Une modification partielle de la mission n'autorise pas un élément incomplet.
        if "modele" not in attrs or attrs.get("latitude") is None:
            raise serializers.ValidationError("Modèle et position obligatoires pour chaque élément 3D.")
        latitude, longitude = attrs.pop("latitude"), attrs.pop("longitude")
        return {"orientation": 0, **attrs, "position": Point(longitude, latitude, srid=4326)}


class ZoneField(serializers.Field):
    """Zone tracée à la main : liste de points [longitude, latitude], sans répéter le premier."""

    default_error_messages = {
        "format": "Format attendu : une liste de points [longitude, latitude].",
        "nombre": "La zone doit avoir de 3 à 100 points.",
        "maroc": "Zone hors des 12 régions du référentiel marocain.",
        "croisement": "Les côtés de la zone se croisent.",
    }

    def to_internal_value(self, data):
        if not isinstance(data, list):
            self.fail("format")
        if not 3 <= len(data) <= 100:
            self.fail("nombre")
        for point in data:
            if not isinstance(point, list) or len(point) != 2:
                self.fail("format")
            if any(type(n) not in (int, float) or not isfinite(n) for n in point):
                self.fail("format")
            if locate(point[1], point[0]) == "?":
                self.fail("maroc")
        zone = Polygon([*data, data[0]], srid=4326)
        if not zone.valid or not zone.area:
            self.fail("croisement")
        return zone

    def to_representation(self, zone):
        return [list(point) for point in zone.exterior_ring.coords[:-1]]


class MissionListeSerializer(serializers.ModelSerializer):
    """Ligne de la liste : aucune donnée personnelle ni sensible (RG-32)."""

    title = serializers.CharField(source="intitule")
    type = serializers.SlugRelatedField(slug_field="code", read_only=True)
    priority = serializers.CharField(source="priorite")
    status = serializers.CharField(source="statut")
    region = serializers.CharField(source="commune.province.region.code")
    region_name = serializers.CharField(source="commune.province.region.nom")
    province = serializers.CharField(source="commune.province.code")
    province_name = serializers.CharField(source="commune.province.nom")
    commune = serializers.CharField(source="commune.nom")
    place = serializers.CharField(source="lieu")
    start_at = serializers.DateTimeField(source="debut_prevu")
    end_at = serializers.DateTimeField(source="fin_prevue")
    unit_id = serializers.IntegerField(source="structure_id")
    unit = serializers.CharField(source="structure.name")
    chief = serializers.CharField(source="chef_pressenti")
    staff = serializers.IntegerField(source="effectif_prevu")
    assigned = serializers.IntegerField(source="affectes")
    report_status = serializers.CharField(source="compte_rendu.statut", default=None)
    elements = ElementSerializer(many=True)
    zone = ZoneField()

    class Meta:
        model = Mission
        fields = [
            "id", "reference", "title", "type", "priority", "status", "region", "region_name",
            "province", "province_name", "commune", "place", "latitude", "longitude",
            "start_at", "end_at", "unit_id", "unit", "chief", "staff", "assigned",
            "confidentialite",
            "report_status", "elements", "zone", "version",
        ]  # fmt: skip


# Ni le chef ni les coordonnées : donnée personnelle et position opérationnelle (RG-32).
COLONNES_EXPORT = (
    ("reference", lambda m: m.reference),
    ("intitule", lambda m: m.intitule),
    ("type", lambda m: m.type.libelle),
    ("priorite", lambda m: m.get_priorite_display()),
    ("statut", lambda m: m.get_statut_display()),
    ("region", lambda m: m.commune.province.region.nom),
    ("province", lambda m: m.commune.province.nom),
    ("commune", lambda m: m.commune.nom),
    ("lieu", lambda m: m.lieu),
    ("debut_prevu", lambda m: _heure_locale(m.debut_prevu)),
    ("fin_prevue", lambda m: _heure_locale(m.fin_prevue)),
    ("structure", lambda m: m.structure.name),
    ("effectif_prevu", lambda m: m.effectif_prevu),
    ("confidentialite", lambda m: m.get_confidentialite_display()),
)


def _heure_locale(valeur):
    return timezone.localtime(valeur).strftime("%Y-%m-%d %H:%M")


def lignes_export(missions):
    for m in missions:
        yield [lire(m) for _, lire in COLONNES_EXPORT]


class MissionSerializer(LocatedSerializer):
    title = serializers.CharField(source="intitule", min_length=5, max_length=150)
    type = serializers.SlugRelatedField(slug_field="code", queryset=TypeMission.objects.all())
    objective = serializers.CharField(source="objectif", min_length=10, max_length=600)
    priority = serializers.ChoiceField(source="priorite", choices=Priorite.choices, required=False)
    authority = serializers.CharField(source="autorite_demandeuse", max_length=150)
    order_ref = serializers.CharField(source="reference_ordre", max_length=40)
    fondement_emploi = serializers.ChoiceField(
        choices=Fondement.choices, default=Fondement.CMD_PROVINCIAL
    )
    authorization_ref = serializers.CharField(
        source="reference_autorisation",
        max_length=120,
        required=False,
        allow_null=True,
        allow_blank=True,
    )
    delegate = serializers.ChoiceField(
        source="delegataire", choices=Delegataire.choices, required=False, allow_null=True
    )
    confidentialite = serializers.ChoiceField(
        choices=Confidentialite.choices, default=Confidentialite.NORMAL
    )
    region = serializers.CharField(source="commune.province.region.code", read_only=True)
    region_name = serializers.CharField(source="commune.province.region.nom", read_only=True)
    province = serializers.CharField(max_length=10)
    province_name = serializers.CharField(source="commune.province.nom", read_only=True)
    commune = serializers.CharField(max_length=120)
    place = serializers.CharField(source="lieu", max_length=150, required=False)
    start_at = serializers.DateTimeField(source="debut_prevu")
    end_at = serializers.DateTimeField(source="fin_prevue")
    unit_id = serializers.PrimaryKeyRelatedField(
        source="structure", queryset=StructureFA.objects.all()
    )
    unit = serializers.CharField(source="structure.name", read_only=True)
    chief = serializers.CharField(
        source="chef_pressenti", max_length=100, required=False, allow_blank=True
    )
    staff = serializers.IntegerField(
        source="effectif_prevu", min_value=1, max_value=2000, required=False, allow_null=True
    )
    vehicles = QuantitesField(source="besoins_vehicules", required=False)
    equipment = EquipementField(source="besoins_materiels", many=True, required=False)
    equipment_other = serializers.CharField(
        source="equipement_autre", max_length=300, required=False, allow_blank=True
    )
    notes = serializers.CharField(max_length=1000, required=False, allow_blank=True)
    elements = ElementSerializer(many=True, required=False, max_length=50)
    zone = ZoneField(required=False, allow_null=True)
    status = serializers.CharField(source="statut", read_only=True)
    started_at = serializers.DateTimeField(source="debut_effectif", read_only=True)

    class Meta:
        model = Mission
        fields = [
            "id", "reference", "title", "type", "objective", "priority", "authority", "order_ref",
            "fondement_emploi", "authorization_ref", "delegate", "confidentialite",
            "region", "region_name", "province", "province_name", "commune", "place",
            "latitude", "longitude", "start_at", "end_at", "started_at", "unit_id", "unit",
            "chief", "staff", "vehicles", "equipment", "equipment_other", "notes", "elements",
            "zone", "status", "version",
        ]  # fmt: skip
        read_only_fields = ["reference", "version"]

    def validate_type(self, type_):
        # Un type retiré de la liste reste valable pour la mission qui le porte déjà.
        if not type_.actif and (self.instance is None or self.instance.type_id != type_.pk):
            raise serializers.ValidationError("Ce type de mission n'est plus proposé.")
        return type_

    def validate(self, attrs):
        attrs = super().validate(attrs)
        province = attrs.pop("province", None)
        nom = attrs.pop("commune", None)
        if province or nom:
            actuelle = self.instance.commune if self.instance else None
            code = province or actuelle.province.code
            nom = nom or actuelle.nom
            trouvees = Commune.objects.defer("contour").filter(province__code=code).select_related("province")
            commune = next((c for c in trouvees if cle_nom(c.nom) == cle_nom(nom)), None)
            if commune is None:
                raise serializers.ValidationError(
                    {"commune": "Commune inconnue dans cette province."}
                )
            attrs["commune"] = commune
        return attrs

    def to_representation(self, mission):
        droits = self.context["droits"]
        # `province` et `commune` sont des saisies : la lecture passe par le référentiel.
        mission_dict = {}
        for champ in self._readable_fields:
            if champ.field_name == "province":
                mission_dict["province"] = mission.commune.province.code
            elif champ.field_name == "commune":
                mission_dict["commune"] = mission.commune.nom
            else:
                valeur = champ.get_attribute(mission)
                mission_dict[champ.field_name] = (
                    None if valeur is None else champ.to_representation(valeur)
                )
        interne = droits.peut("interne", mission)
        sensible = droits.peut("sensible", mission)
        if not sensible:
            for champ in ("authorization_ref", "delegate"):
                del mission_dict[champ]
        mission_dict["access"] = {"internal": interne, "sensitive": sensible}
        mission_dict["rights"] = [d for d in sorted(TOUS) if droits.peut(d, mission)]
        mission_dict["actions"] = cycle.actions_possibles(mission, droits)
        mission_dict["needs_regularization"] = cycle.a_regulariser(mission)
        mission_dict |= _decisions(mission)
        if interne:
            mission_dict |= _interne(mission)
        if sensible:
            consultation = getattr(mission, "consultation_ministre", None)
            mission_dict["minister_consultation"] = (
                ConsultationSerializer(consultation).data if consultation else None
            )
        return mission_dict


def _decisions(mission):
    """Dernière décision encore en vigueur, comme dans le frontend."""
    etat = dict.fromkeys(("validation", "refusal", "suspension", "cancellation"))
    A = ActionMission
    champs = {
        A.VALIDER: "validation",
        A.REGULARISER: "validation",
        A.REFUSER: "refusal",
        A.SUSPENDRE: "suspension",
        A.ANNULER: "cancellation",
    }
    for t in mission.transitions.all():
        if t.action in champs:
            etat[champs[t.action]] = {
                "by": nom_utilisateur(t.acteur),
                "at": t.horodatage,
                "reason": t.motif or "",
            }
        if t.action == A.VALIDER:
            etat["refusal"] = None
        if t.action == A.REPRENDRE:
            etat["suspension"] = None
    return etat


def _interne(mission):
    documents = list(mission.documents.all())
    affectations = list(mission.affectations_agents.all())
    ordre = [d for d in documents if d.nature == NatureDocument.ORDRE_MISSION]
    pieces = [d for d in documents if d.nature == NatureDocument.PIECE_MISSION]
    cr = getattr(mission, "compte_rendu", None)
    return {
        "chief_id": next((a.agent_id for a in affectations if a.est_chef), None),
        "personnel": [
            {
                **AgentSerializer(a.agent).data,
                "agent_id": a.agent_id,
                "name": nom_agent(a.agent),
                "role": a.fonction.libelle,
            }
            for a in affectations
        ],
        "assigned_vehicles": [
            VehiculeSerializer(a.vehicule).data for a in mission.affectations_vehicules.all()
        ],
        "materials": [
            {
                "item_id": a.article_id,
                "name": a.article.designation,
                "category": a.article.categorie,
                "planned": a.quantite_prevue,
                "assigned": a.quantite_affectee,
                "condition": a.etat,
            }
            for a in mission.allocations_materiel.all()
        ],
        "order_file": DocumentSerializer(ordre[0]).data if ordre else None,
        "attachments": DocumentSerializer(pieces, many=True).data,
        "report": CompteRenduSerializer(cr).data if cr else None,
        "history": [
            {
                "at": e.horodatage,
                "kind": e.type,
                "by": nom_utilisateur(e.acteur),
                "detail": e.detail,
            }
            for e in mission.evenements.all()
        ],
    }


class DocumentSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="nom_original")
    type = serializers.CharField(source="type_mime")
    size = serializers.IntegerField(source="taille")
    url = serializers.SerializerMethodField()

    class Meta:
        model = Document
        fields = ["id", "nature", "name", "type", "size", "url", "depose_le"]

    def get_url(self, document):
        return f"/api/missions/{document.mission_id}/documents/{document.pk}/"


class DepotSerializer(serializers.Serializer):
    nature = serializers.ChoiceField(choices=NatureDocument.choices)
    fichier = serializers.FileField(max_length=255, allow_empty_file=True)


class ConsultationSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConsultationMinistre
        fields = ["consulte_le", "moyen", "interlocuteur", "observations", "saisi_le"]
        read_only_fields = ["saisi_le"]


class IncidentSerializer(serializers.ModelSerializer):
    at = serializers.DateTimeField(source="survenu_le")
    level = serializers.ChoiceField(source="niveau", choices=NiveauIncident.choices)
    text = serializers.CharField(source="description", max_length=1000)

    class Meta:
        model = Incident
        fields = ["at", "level", "text"]


def _texte(source=None):
    options = {"source": source} if source else {}
    return serializers.CharField(max_length=2000, required=False, allow_blank=True, **options)


class DateVideField(serializers.DateTimeField):
    """Le formulaire envoie une chaîne vide pour une date non saisie."""

    def run_validation(self, data=serializers.empty):
        return super().run_validation(None if data == "" else data)


class ChoixVideField(serializers.ChoiceField):
    def run_validation(self, data=serializers.empty):
        return super().run_validation(None if data == "" else data)


class CompteRenduSerializer(serializers.ModelSerializer):
    status = serializers.CharField(source="statut", read_only=True)
    actual_end_at = DateVideField(source="fin_effective", required=False, allow_null=True)
    result = _texte("resultat")
    objectives = ChoixVideField(
        source="objectifs", choices=Objectifs.choices, required=False, allow_null=True
    )
    objectives_detail = _texte("objectifs_detail")
    observations = _texte()
    recommendations = _texte("recommandations")
    incidents = IncidentSerializer(many=True, required=False)
    attachments = DocumentSerializer(source="documents", many=True, read_only=True)
    submitted_at = serializers.DateTimeField(source="soumis_le", read_only=True)
    submitted_by = serializers.SerializerMethodField()
    reviewed_at = serializers.DateTimeField(source="revu_le", read_only=True)
    reviewed_by = serializers.SerializerMethodField()
    refusal_reason = serializers.CharField(source="motif_refus", read_only=True)

    class Meta:
        model = CompteRendu
        fields = [
            "status", "actual_end_at", "result", "objectives", "objectives_detail", "incidents",
            "observations", "recommendations", "attachments", "submitted_at", "submitted_by",
            "reviewed_at", "reviewed_by", "refusal_reason", "version",
        ]  # fmt: skip
        read_only_fields = ["version"]

    def get_submitted_by(self, cr):
        return nom_utilisateur(cr.soumis_par)

    def get_reviewed_by(self, cr):
        return nom_utilisateur(cr.revu_par)


class VersionSerializer(serializers.Serializer):
    version = serializers.IntegerField(required=False)


class TransitionSerializer(VersionSerializer):
    action = serializers.ChoiceField(choices=ActionMission.choices)
    reason = serializers.CharField(required=False, default="", allow_blank=True, max_length=400)


class RevueSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["valider", "refuser"])
    reason = serializers.CharField(required=False, default="", allow_blank=True, max_length=400)


class FonctionField(serializers.SlugRelatedField):
    def __init__(self, **kwargs):
        super().__init__(slug_field="libelle", queryset=Fonction.objects.all(), **kwargs)


class LigneAgentSerializer(serializers.Serializer):
    agent_id = serializers.IntegerField()
    role = FonctionField()


class AffectationAgentsSerializer(VersionSerializer):
    entries = LigneAgentSerializer(many=True, allow_empty=False)


class FonctionSerializer(serializers.Serializer):
    role = FonctionField()


class AffectationVehiculesSerializer(VersionSerializer):
    vehicle_ids = serializers.ListField(child=serializers.IntegerField(), allow_empty=False)


class MaterielSerializer(serializers.Serializer):
    planned = serializers.IntegerField(min_value=1, max_value=QUANTITE_MAX)
    assigned = serializers.IntegerField(min_value=0, max_value=QUANTITE_MAX)
    condition = serializers.ChoiceField(choices=EtatMateriel.choices)


class AgentSerializer(serializers.ModelSerializer):
    grade = serializers.CharField(source="grade.libelle")
    first_name = serializers.CharField(source="prenom")
    last_name = serializers.CharField(source="nom")
    unit = serializers.CharField(source="structure.name")

    class Meta:
        model = Agent
        fields = ["id", "matricule", "grade", "first_name", "last_name", "unit", "position"]


class VehiculeSerializer(serializers.ModelSerializer):
    plate = serializers.CharField(source="immatriculation")
    type = serializers.CharField(source="type.code")
    brand = serializers.CharField(source="marque")
    unit = serializers.CharField(source="structure.name")
    driver = serializers.SerializerMethodField()

    class Meta:
        model = Vehicule
        fields = ["id", "plate", "type", "brand", "driver", "unit", "etat"]

    def get_driver(self, vehicule):
        return nom_agent(vehicule.conducteur) if vehicule.conducteur else ""


GROUPES = {
    "preparation": models.Q(statut__in=[S.PLANIFIEE, S.EN_ATTENTE, S.VALIDEE]),
    "a_valider": models.Q(statut=S.EN_ATTENTE)
    | models.Q(compte_rendu__statut=StatutCompteRendu.SOUMIS),
    "en_cours": models.Q(statut__in=[S.EN_COURS, S.SUSPENDUE]),
    "terminee": models.Q(statut=S.TERMINEE),
}
# Filtre de la carte du monde, absent des statistiques : ni close ni annulée.
FILTRES_GROUPE = {**GROUPES, "ouverte": ~models.Q(statut__in=[S.TERMINEE, S.ANNULEE])}


class FiltreMissionSerializer(serializers.Serializer):
    """Paramètres de la liste, identiques aux filtres du frontend."""

    type = serializers.CharField(required=False)
    status = serializers.ChoiceField(choices=S.choices, required=False)
    group = serializers.ChoiceField(choices=list(FILTRES_GROUPE), required=False)
    unit = serializers.IntegerField(required=False)
    to = serializers.DateField(required=False)
    archives = serializers.BooleanField(required=False, default=False)

    def get_fields(self):
        # `from` est un mot réservé de Python.
        return {**super().get_fields(), "from": serializers.DateField(required=False)}
