from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from rest_framework import serializers

from .models import Profile


class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = ["role", "phone", "organization"]


PROFILE_FIELDS = ("role", "phone", "organization")


class UserSerializer(serializers.ModelSerializer):
    profile = ProfileSerializer(read_only=True)
    role = serializers.ChoiceField(
        choices=Profile.ROLE_CHOICES, write_only=True, required=False
    )
    phone = serializers.CharField(write_only=True, required=False, allow_blank=True)
    organization = serializers.CharField(
        write_only=True, required=False, allow_blank=True
    )

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "first_name",
            "last_name",
            "email",
            "is_active",
            "profile",
            "role",
            "phone",
            "organization",
        ]

    def _pop_profile_fields(self, validated_data):
        return {k: validated_data.pop(k) for k in PROFILE_FIELDS if k in validated_data}

    @transaction.atomic
    def update(self, instance, validated_data):
        profile_fields = self._pop_profile_fields(validated_data)
        if profile_fields:
            Profile.objects.update_or_create(user=instance, defaults=profile_fields)
        return super().update(instance, validated_data)


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    role = serializers.ChoiceField(
        choices=Profile.ROLE_CHOICES, write_only=True, default="user"
    )
    phone = serializers.CharField(write_only=True, required=False, allow_blank=True)
    organization = serializers.CharField(
        write_only=True, required=False, allow_blank=True
    )

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "first_name",
            "last_name",
            "email",
            "password",
            "role",
            "phone",
            "organization",
        ]

    def validate(self, attrs):
        validate_password(
            attrs["password"],
            User(username=attrs["username"], email=attrs.get("email", "")),
        )
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        role = validated_data.pop("role", "user")
        phone = validated_data.pop("phone", "")
        organization = validated_data.pop("organization", "")
        password = validated_data.pop("password")
        user = User.objects.create_user(password=password, **validated_data)
        Profile.objects.filter(user=user).update(
            role=role, phone=phone, organization=organization
        )
        return user
