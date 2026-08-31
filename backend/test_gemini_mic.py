"""
Standalone test script -- verifies the Gemini Live STT pipeline works
correctly BEFORE we wire it into Django Channels/WebSockets.

Records audio directly from your microphone using `sounddevice`,
streams it to Gemini in real time, and prints interim/final
transcriptions to the terminal.

Run with:  python -u test_gemini_mic.py
Stop with: Ctrl+C
"""

import asyncio
import os
import sys

import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

import numpy as np
import sounddevice as sd

from transcriptions.services.stt.gemini_provider import GeminiSTTProvider

SAMPLE_RATE = 16000
CHANNELS = 1
CHUNK_DURATION_SEC = 0.1
CHUNK_SAMPLES = int(SAMPLE_RATE * CHUNK_DURATION_SEC)


async def print_events(provider: GeminiSTTProvider) -> None:
    async for event in provider.events():
        kind = "FINAL  " if event.is_final else "interim"
        lang = f" [{event.language_code}]" if event.language_code else ""
        print(f"[{kind}]{lang} {event.text}")


async def main() -> None:
    provider = GeminiSTTProvider()
    await provider.start()

    print_task = asyncio.create_task(print_events(provider))

    loop = asyncio.get_event_loop()
    audio_queue: asyncio.Queue = asyncio.Queue()

    def audio_callback(indata, frames, time_info, status):
        if status:
            print(f"Audio status: {status}", file=sys.stderr)
        pcm16 = (indata[:, 0] * 32767).astype(np.int16).tobytes()
        loop.call_soon_threadsafe(audio_queue.put_nowait, pcm16)

    stream = sd.InputStream(
        samplerate=SAMPLE_RATE,
        channels=CHANNELS,
        dtype="float32",
        blocksize=CHUNK_SAMPLES,
        callback=audio_callback,
    )

    print("Listening... speak in Hindi, English, or both. Press Ctrl+C to stop.\n")
    stream.start()

    try:
        while True:
            chunk = await audio_queue.get()
            await provider.send_audio_chunk(chunk)
    except KeyboardInterrupt:
        pass
    finally:
        stream.stop()
        stream.close()
        await provider.stop()
        print_task.cancel()
        try:
            await print_task
        except asyncio.CancelledError:
            pass


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nStopped.")