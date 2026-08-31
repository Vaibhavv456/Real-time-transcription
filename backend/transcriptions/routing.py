"""
WebSocket URL routing for the transcriptions app.

This is imported by config/asgi.py to route WebSocket connections
(as opposed to normal HTTP requests, which go through Django's usual
URLconf in config/urls.py).
"""

from django.urls import re_path

from . import consumers

websocket_urlpatterns = [
    re_path(r"ws/transcribe/$", consumers.TranscriptionConsumer.as_asgi()),
]