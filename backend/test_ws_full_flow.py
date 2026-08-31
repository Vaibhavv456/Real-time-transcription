"""
Full end-to-end test of the WebSocket consumer:
  - connects to /ws/transcribe/
  - sends "start"
  - streams real microphone audio as binary frames
  - prints back interim/final transcripts received from the server
  - sends "stop" on Ctrl+C

This proves the consumer correctly bridges browser-style WebSocket
messages to the Gemini provider, before we wire up the actual frontend.
"""

import asyncio
import json

import numpy as np
import sounddevice as sd
import websockets

SAMPLE_RATE = 16000
CHUNK_DURATION_SEC = 0.1
CHUNK_SAMPLES = int(SAMPLE_RATE * CHUNK_DURATION_SEC)

WS_URL = "ws://127.0.0.1:8000/ws/transcribe/"


async def main():
    async with websockets.connect(WS_URL) as ws:
        ready_msg = await ws.recv()
        print("Server:", ready_msg)

        await ws.send(json.dumps({"type": "start"}))
        print("Sent: start")

        loop = asyncio.get_event_loop()
        audio_queue: asyncio.Queue = asyncio.Queue()

        def audio_callback(indata, frames, time_info, status):
            pcm16 = (indata[:, 0] * 32767).astype(np.int16).tobytes()
            loop.call_soon_threadsafe(audio_queue.put_nowait, pcm16)

        stream = sd.InputStream(
            samplerate=SAMPLE_RATE,
            channels=1,
            dtype="float32",
            blocksize=CHUNK_SAMPLES,
            callback=audio_callback,
        )
        stream.start()

        async def send_audio():
            while True:
                chunk = await audio_queue.get()
                await ws.send(chunk)

        async def receive_transcripts():
            async for message in ws:
                data = json.loads(message)
                print(data)

        print("Listening... speak now. Press Ctrl+C to stop.\n")
        send_task = asyncio.create_task(send_audio())
        recv_task = asyncio.create_task(receive_transcripts())

        try:
            await asyncio.gather(send_task, recv_task)
        except KeyboardInterrupt:
            pass
        finally:
            stream.stop()
            stream.close()
            send_task.cancel()
            recv_task.cancel()
            await ws.send(json.dumps({"type": "stop"}))


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nStopped.")