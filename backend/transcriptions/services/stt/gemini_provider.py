"""
Gemini Live API implementation of SpeechToTextProvider.

Uses the dedicated `gemini-3.5-transcribe-live` model, configured for
verbatim transcription (not translation, not conversational replies).
`language_codes` is intentionally omitted from the config -- per the
installed SDK's field documentation, automatic language detection
(including code-switching between languages, e.g. Hindi/English) is
the default behavior in that case.
"""

import asyncio
import logging
from typing import AsyncIterator, Optional

from django.conf import settings
from google import genai
from google.genai import types

from .base import SpeechToTextProvider, TranscriptEvent

logger = logging.getLogger(__name__)

GEMINI_LIVE_MODEL = "models/gemini-3.5-transcribe-live"

# 16kHz mono PCM16 -- matches the format produced by the frontend's
# AudioWorklet (see frontend/src/hooks/useAudioRecorder.ts).
AUDIO_MIME_TYPE = "audio/pcm;rate=16000"


class GeminiSTTProvider(SpeechToTextProvider):
    def __init__(self) -> None:
        api_key = settings.GEMINI_API_KEY
        if not api_key:
            raise RuntimeError(
                "GEMINI_API_KEY is not set. Add it to backend/.env "
                "(see .env.example)."
            )
        self._client = genai.Client(api_key=api_key)
        self._session_ctx = None
        self._session = None
        self._event_queue: asyncio.Queue[Optional[TranscriptEvent]] = asyncio.Queue()
        self._receive_task: Optional[asyncio.Task] = None

    async def start(self) -> None:
        config = types.LiveConnectConfig(
            response_modalities=["TEXT"],
            input_audio_transcription=types.AudioTranscriptionConfig(
                mode=types.AudioTranscriptionConfigMode.VERBATIM,
            ),
        )

        self._session_ctx = self._client.aio.live.connect(
            model=GEMINI_LIVE_MODEL,
            config=config,
        )
        self._session = await self._session_ctx.__aenter__()

        self._receive_task = asyncio.create_task(self._receive_loop())
        logger.info("Gemini Live session started (%s)", GEMINI_LIVE_MODEL)

    async def _receive_loop(self) -> None:
        try:
            async for message in self._session.receive():
                content = message.server_content
                if content is None:
                    continue

                if content.interim_input_transcription is not None:
                    t = content.interim_input_transcription
                    await self._event_queue.put(
                        TranscriptEvent(
                            text=t.text or "",
                            is_final=False,
                            language_code=t.language_code,
                        )
                    )

                if content.input_transcription is not None:
                    t = content.input_transcription
                    await self._event_queue.put(
                        TranscriptEvent(
                            text=t.text or "",
                            is_final=bool(t.finished),
                            language_code=t.language_code,
                        )
                    )
        except Exception:
            logger.exception("Gemini receive loop terminated unexpectedly")
        finally:
            await self._event_queue.put(None)

    async def send_audio_chunk(self, pcm16_bytes: bytes) -> None:
        if self._session is None:
            raise RuntimeError("Provider not started -- call start() first.")
        await self._session.send_realtime_input(
            audio=types.Blob(data=pcm16_bytes, mime_type=AUDIO_MIME_TYPE)
        )

    async def events(self) -> AsyncIterator[TranscriptEvent]:
        while True:
            event = await self._event_queue.get()
            if event is None:
                break
            yield event

    async def stop(self) -> None:
        if self._receive_task is not None:
            self._receive_task.cancel()
            try:
                await self._receive_task
            except asyncio.CancelledError:
                pass
            self._receive_task = None

        if self._session_ctx is not None:
            try:
                await self._session_ctx.__aexit__(None, None, None)
            except Exception:
                logger.exception("Error closing Gemini Live session")
            self._session_ctx = None
            self._session = None

        logger.info("Gemini Live session stopped")