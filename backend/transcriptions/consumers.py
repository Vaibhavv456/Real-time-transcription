"""
WebSocket consumer that bridges browser audio streaming with the
Gemini Live STT provider, and persists the resulting transcript to
the database.

Protocol (see docs/API.md for full spec):

Client -> Server:
  - Connect with ?device_id=<uuid> query parameter (browsers cannot
    set custom headers on WebSocket connections, so the device/owner
    token is passed this way instead of the X-Device-Id header used
    by the plain REST API).
  - Binary frames: raw 16kHz mono PCM16 audio chunks
  - JSON text frames:
      {"type": "start"}   -- begin a new transcription session
      {"type": "stop"}    -- end the session, finalize and save

Server -> Client (JSON text frames):
  {"type": "ready"}
  {"type": "interim", "text": "...", "languageCode": "hi"|null}
  {"type": "final", "text": "...", "languageCode": "hi"|null}
  {"type": "error", "code": "...", "message": "..."}
  {"type": "stopped", "transcriptionId": "..."}

Note on finalization: Gemini's Live API does not always emit a proper
"final" transcription event before a session ends (e.g. if the user
stops recording mid-utterance). To avoid silently losing that speech,
this consumer tracks the most recent interim text and, if nothing
"finalized" it, saves it as a segment when the session stops.
"""

import asyncio
import json
import logging

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer

from .services.stt.gemini_provider import GeminiSTTProvider
from .services.transcription_service import (
    append_final_segment,
    create_transcription_session,
    finalize_transcription_session,
    mark_transcription_error,
)

logger = logging.getLogger(__name__)


class TranscriptionConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        query_string = self.scope.get("query_string", b"").decode("utf-8")
        params = dict(
            pair.split("=", 1) for pair in query_string.split("&") if "=" in pair
        )
        self.owner_token = params.get("device_id")

        if not self.owner_token:
            await self.close(code=4001)
            return

        await self.accept()
        self.provider = None
        self.forward_task = None
        self.transcription = None
        self.pending_interim_text = ""
        self.pending_interim_language = None
        await self.send(text_data=json.dumps({"type": "ready"}))
        logger.info("WebSocket connected: %s", self.channel_name)

    async def disconnect(self, close_code):
        await self._flush_pending_interim()
        await self._stop_provider()
        if (
            self.transcription is not None
            and self.transcription.status == "recording"
        ):
            await database_sync_to_async(finalize_transcription_session)(
                self.transcription
            )
        logger.info(
            "WebSocket disconnected: %s (code=%s)", self.channel_name, close_code
        )

    async def receive(self, text_data=None, bytes_data=None):
        if bytes_data is not None:
            await self._handle_audio_chunk(bytes_data)
            return

        if text_data is not None:
            try:
                message = json.loads(text_data)
            except json.JSONDecodeError:
                await self._send_error("INVALID_MESSAGE", "Malformed JSON received.")
                return

            msg_type = message.get("type")
            if msg_type == "start":
                await self._start_session()
            elif msg_type == "stop":
                await self._stop_session()
            else:
                await self._send_error(
                    "UNKNOWN_MESSAGE_TYPE", f"Unknown message type: {msg_type}"
                )

    async def _start_session(self):
        if self.provider is not None:
            return
        try:
            self.transcription = await database_sync_to_async(
                create_transcription_session
            )(self.owner_token)

            self.provider = GeminiSTTProvider()
            await self.provider.start()
            self.forward_task = asyncio.create_task(self._forward_transcripts())
        except Exception as exc:
            logger.exception("Failed to start Gemini STT session")
            await self._send_error(
                "STT_CONNECTION_FAILED",
                f"Could not connect to the speech-to-text service: {exc}",
            )
            self.provider = None

    async def _handle_audio_chunk(self, chunk: bytes):
        if self.provider is None:
            return
        try:
            await self.provider.send_audio_chunk(chunk)
        except Exception as exc:
            logger.exception("Failed to forward audio chunk to Gemini")
            await self._send_error(
                "STT_SEND_FAILED", f"Failed to process audio: {exc}"
            )

    async def _forward_transcripts(self):
        try:
            async for event in self.provider.events():
                if event.is_final:
                    if event.text.strip():
                        await database_sync_to_async(append_final_segment)(
                            self.transcription, event.text, event.language_code
                        )
                    # A proper final event clears any pending interim
                    # text, since it has now been superseded/confirmed.
                    self.pending_interim_text = ""
                    self.pending_interim_language = None
                else:
                    self.pending_interim_text = event.text
                    self.pending_interim_language = event.language_code

                await self.send(
                    text_data=json.dumps(
                        {
                            "type": "final" if event.is_final else "interim",
                            "text": event.text,
                            "languageCode": event.language_code,
                        }
                    )
                )
        except asyncio.CancelledError:
            pass
        except Exception as exc:
            logger.exception("Error while forwarding transcripts")
            await self._send_error(
                "STT_STREAM_ERROR", f"Transcription stream error: {exc}"
            )

    async def _flush_pending_interim(self):
        """
        Save any leftover interim text that never received a proper
        "final" event from the provider before the session ended.
        """
        if self.transcription is not None and self.pending_interim_text.strip():
            await database_sync_to_async(append_final_segment)(
                self.transcription,
                self.pending_interim_text,
                self.pending_interim_language,
            )
            self.pending_interim_text = ""
            self.pending_interim_language = None

    async def _stop_session(self):
        await self._stop_provider()
        await self._flush_pending_interim()

        transcription_id = None
        if self.transcription is not None:
            updated = await database_sync_to_async(finalize_transcription_session)(
                self.transcription
            )
            transcription_id = str(updated.id)

        await self.send(
            text_data=json.dumps(
                {"type": "stopped", "transcriptionId": transcription_id}
            )
        )

    async def _stop_provider(self):
        if self.forward_task is not None:
            self.forward_task.cancel()
            try:
                await self.forward_task
            except asyncio.CancelledError:
                pass
            self.forward_task = None

        if self.provider is not None:
            try:
                await self.provider.stop()
            except Exception:
                logger.exception("Error stopping Gemini provider")
            self.provider = None

    async def _send_error(self, code: str, message: str):
        if self.transcription is not None:
            await database_sync_to_async(mark_transcription_error)(
                self.transcription
            )
        await self.send(
            text_data=json.dumps({"type": "error", "code": code, "message": message})
        )