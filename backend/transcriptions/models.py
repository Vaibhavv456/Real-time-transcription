"""
Database models for transcription sessions.

Design notes:
- No user authentication in the MVP (per project decision). Instead,
  each Transcription is scoped to an anonymous `owner_token` -- a UUID
  generated and persisted in the browser's localStorage. This lets a
  user see "their own" history without requiring login, while keeping
  the schema ready for real auth later (swapping owner_token filtering
  for a real ForeignKey to a User model is a small, isolated change).
- TranscriptSegment stores the fine-grained, ordered pieces of a
  transcription (each finalized chunk from the STT provider), rather
  than only storing one big text blob. This gives us a proper
  relational structure and room for future features (e.g. per-segment
  language stats) without a schema rewrite.
"""

import uuid

from django.db import models


class Transcription(models.Model):
    class Status(models.TextChoices):
        RECORDING = "recording", "Recording"
        COMPLETED = "completed", "Completed"
        ERROR = "error", "Error"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner_token = models.CharField(max_length=64, db_index=True)

    title = models.CharField(max_length=255, default="Untitled Transcription")
    full_text = models.TextField(blank=True, default="")
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.RECORDING
    )
    languages = models.JSONField(null=True, blank=True)  # e.g. ["hi", "en"]
    duration_seconds = models.PositiveIntegerField(default=0)

    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["owner_token", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.title} ({self.id})"


class TranscriptSegment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    transcription = models.ForeignKey(
        Transcription, related_name="segments", on_delete=models.CASCADE
    )
    sequence_number = models.PositiveIntegerField()
    text = models.TextField()
    is_final = models.BooleanField(default=True)
    language_code = models.CharField(max_length=10, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sequence_number"]
        indexes = [
            models.Index(fields=["transcription", "sequence_number"]),
        ]

    def __str__(self) -> str:
        return f"Segment {self.sequence_number} of {self.transcription_id}"