from rest_framework import serializers

from .platforms import VALID_PLATFORM_IDS


class SocialEngageSerializer(serializers.Serializer):
    platform_id = serializers.CharField(max_length=32)

    def validate_platform_id(self, value):
        key = (value or '').strip().lower()
        if key not in VALID_PLATFORM_IDS:
            raise serializers.ValidationError('Unknown social platform.')
        return key