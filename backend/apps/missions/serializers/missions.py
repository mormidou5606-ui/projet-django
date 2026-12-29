"""Mission : liste et fiche (MLD § 11). Noms anglais côté API, français en base."""

from rest_framework import serializers

from apps.cartographie.groupes import resumer
from apps.cartographie.serializers import ElementSerializer
from apps.documents.models import NatureDocument
from apps.documents.serializers import DocumentSerializer
from apps.referentiels.models import ModeleVehicule, TypeMission
from apps.structures.models import StructureFA
from apps.structures.serializers import AgentSerializer, VehiculeSerializer
from apps.territoire.models import Commune
from common.geo import LocatedSerializer
from common.modeles import cle_nom

from ..models import Mission
from ..models.execution import ActionMission
from ..models.mission import Confidentialite, Delegataire, Fondement, Priorite
from ..permissions import TOUS
from ..services import cycle
from ..services.commun import nom_utilisateur
from .actions import ConsultationSerializer
from .champs import EquipementField, QuantitesField, ZoneField
from .comptes_rendus import CompteRenduSerializer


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
        mission_dict["groups"] = resumer(mission.elements.all(), ModeleVehicule.values)
        mission_dict["access"] = {"internal": interne, "sensitive": sensible}
        mission_dict["rights"] = [d for d in sorted(TOUS) if droits.peut(d, mission)]
        mission_dict["actions"] = cycle.actions_possibles(mission, droits)
        mission_dict["needs_regularization"] = cycle.a_regulariser(mission)
        mission_dict |= decisions(mission)
        if interne:
            mission_dict |= donnees_internes(mission)
        if sensible:
            consultation = getattr(mission, "consultation_ministre", None)
            mission_dict["minister_consultation"] = (
                ConsultationSerializer(consultation).data if consultation else None
            )
        return mission_dict


def decisions(mission):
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


def donnees_internes(mission):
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
                "name": a.agent.nom_complet,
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
