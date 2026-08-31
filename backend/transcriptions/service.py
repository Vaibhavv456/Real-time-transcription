"""
Business logic for creating and finalizing transcription sessions.

Kept separate from the WebSocket consumer so that:
  - the consumer stays focused on protocol/connection handling
  - this logic is unit-testable without needing a live WebSocket
  - if we ever add a non-WebSocket way to create transcriptions
    (e.g. file upload), it can reuse this same service
"""

from typing import Optional

from django.db import transaction
from django.utils import timezone

from ..models import Transcription, TranscriptSegment


def create_transcription_session(owner_token: str) -> Transcription:
    return Transcription.objects.create(
        owner_token=owner_token,
        status=Transcription.Status.RECORDING,
    )


@transaction.atomic
def append_final_segment(
    transcription: Transcription,
    text: str,
    language_code: Optional[str],
) -> TranscriptSegment:
    next_seq = transcription.segments.count()
    segment = TranscriptSegment.objects.create(
        transcription=transcription,
        sequence_number=next_seq,
        text=text,
        is_final=True,
        language_code=language_code,
    )

    # Keep full_text in sync incrementally so it's always accurate,
    # even if the session ends unexpectedly without a clean "stop".
    transcription.full_text = (
        f"{transcription.full_text} {text}".strip()
        if transcription.full_text
        else text
    )

    if language_code:
        existing_languages = set(transcription.languages or [])
        existing_languages.add(language_code)
        transcription.languages = sorted(existing_languages)

    transcription.save(update_fields=["full_text", "languages", "updated_at"])
    return segment


def finalize_transcription_session(transcription: Transcription) -> Transcription:
    transcription.status = Transcription.Status.COMPLETED
    transcription.ended_at = timezone.now()
    if transcription.started_at:
        delta = transcription.ended_at - transcription.started_at
        transcription.duration_seconds = max(0, int(delta.total_seconds()))
    transcription.save(
        update_fields=["status", "ended_at", "duration_seconds", "updated_at"]
    )
    return transcription


def mark_transcription_error(transcription: Transcription) -> Transcription:
    transcription.status = Transcription.Status.ERROR
    transcription.ended_at = timezone.now()
    transcription.save(update_fields=["status", "ended_at", "updated_at"])
    return transcription