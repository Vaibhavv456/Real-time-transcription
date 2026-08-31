import asyncio
import websockets


async def test():
    async with websockets.connect("ws://127.0.0.1:8000/ws/transcribe/") as ws:
        msg = await ws.recv()
        print("Received:", msg)


asyncio.run(test())