"""
ASGI config for the Real-Time Transcription backend.

Routes plain HTTP requests to Django's normal view/URL system, and
WebSocket connections to Django Channels for real-time audio streaming.
"""

import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

# This must be called before importing anything that touches Django models,
# to make sure Django's app registry is fully loaded first.
django_asgi_app = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402

import transcriptions.routing  # noqa: E402

application = ProtocolTypeRouter(
    {
        "http": django_asgi_app,
        "websocket": URLRouter(transcriptions.routing.websocket_urlpatterns),
    }
)