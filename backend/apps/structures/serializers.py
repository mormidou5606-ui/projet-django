from django.contrib.auth.models import User
from rest_framework import serializers

from common.geo import LocatedSerializer

from .models import StructureFA


class UserBriefSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name"]


class StructureSerializer(LocatedSerializer):
    type_display = serializers.CharField(source="get_type_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    members = UserBriefSerializer(many=True, read_only=True)
    members_ids = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(),
        source="members",
        many=True,
        required=False,
        write_only=True,
    )

    class Meta:
        model = StructureFA
        # Champs du module missions : exposés avec son API (phase 6).
        exclude = ["code", "niveau", "parent", "region", "province", "responsable", "actif", "position"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["members_ids"] = [member["id"] for member in data["members"]]
        request = self.context.get("request")
        if (
            request
            and getattr(getattr(request.user, "profile", None), "role", None) != "admin"
        ):
            data.pop("contact_email", None)
            data.pop("contact_phone", None)
        return data
