"""
DRF serializers for the Transcription CRUD API.
"""

from rest_framework import serializers

from .models import Transcription, TranscriptSegment


class TranscriptSegmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = TranscriptSegment
        fields = [
            "id",
            "sequence_number",
            "text",
            "is_final",
            "language_code",
            "created_at",
        ]


class TranscriptionListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for the dashboard list view (no segments)."""

    preview = serializers.SerializerMethodField()

    class Meta:
        model = Transcription
        fields = [
            "id",
            "title",
            "preview",
            "status",
            "languages",
            "duration_seconds",
            "created_at",
            "updated_at",
        ]

    def get_preview(self, obj: Transcription) -> str:
        text = obj.full_text or ""
        return text[:150] + ("…" if len(text) > 150 else "")


class TranscriptionDetailSerializer(serializers.ModelSerializer):
    """Full serializer including all segments, for the detail view."""

    segments = TranscriptSegmentSerializer(many=True, read_only=True)

    class Meta:
        model = Transcription
        fields = [
            "id",
            "title",
            "full_text",
            "status",
            "languages",
            "duration_seconds",
            "started_at",
            "ended_at",
            "created_at",
            "updated_at",
            "segments",
        ]
        read_only_fields = [
            "id",
            "status",
            "languages",
            "duration_seconds",
            "started_at",
            "ended_at",
            "created_at",
            "updated_at",
            "segments",
        ]