"""
Abstract interface for speech-to-text providers.

This exists so the rest of the application (WebSocket consumer, session
management, persistence) never talks to Gemini (or any other STT vendor)
directly. If we ever need to swap providers -- e.g. to a self-hosted
Whisper model, or Deepgram -- only a new class implementing this same
interface needs to be written. No other code should need to change.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import AsyncIterator, Optional


@dataclass
class TranscriptEvent:
    """A single transcription update from the STT provider."""

    text: str
    is_final: bool
    language_code: Optional[str] = None


class SpeechToTextProvider(ABC):
    """
    Abstract base class for real-time speech-to-text providers.

    Usage pattern:
        provider = SomeSTTProvider()
        await provider.start()
        await provider.send_audio_chunk(pcm16_bytes)
        async for event in provider.events():
            ...
        await provider.stop()
    """

    @abstractmethod
    async def start(self) -> None:
        """Open the underlying connection/session with the STT service."""
        raise NotImplementedError

    @abstractmethod
    async def send_audio_chunk(self, pcm16_bytes: bytes) -> None:
        """Send a chunk of raw 16kHz mono PCM16 audio to the provider."""
        raise NotImplementedError

    @abstractmethod
    def events(self) -> AsyncIterator[TranscriptEvent]:
        """
        Async generator yielding TranscriptEvent objects as they arrive
        from the provider (interim and final transcription updates).
        """
        raise NotImplementedError

    @abstractmethod
    async def stop(self) -> None:
        """Close the underlying connection/session cleanly."""
        raise NotImplementedError