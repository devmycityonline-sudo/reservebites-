from rest_framework import serializers

from rb.models import Floor


class FloorSerializer(serializers.ModelSerializer):
    table_count = serializers.SerializerMethodField()

    class Meta:
        model = Floor
        fields = (
            'id',
            'branch',
            'name',
            'display_order',
            'is_active',
            'table_count',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'branch', 'is_active', 'table_count', 'created_at', 'updated_at')

    def get_table_count(self, obj):
        return obj.tables.filter(is_active=True).count()


class FloorWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Floor
        fields = ('name', 'display_order')

    def validate_name(self, value):
        trimmed = (value or '').strip()
        if not trimmed:
            raise serializers.ValidationError('Floor name is required.')
        return trimmed


class FloorReorderEntrySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    display_order = serializers.IntegerField(min_value=0)


class FloorReorderSerializer(serializers.Serializer):
    floors = FloorReorderEntrySerializer(many=True)
