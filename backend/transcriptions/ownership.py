"""
Helper for scoping transcriptions to an anonymous "owner token" instead
of a real authenticated user.

Per the project's MVP decision, there is no login system -- each browser
generates and persists a random UUID (see frontend/src/utils/deviceId.ts)
and sends it on every request/WebSocket connection via the
`X-Device-Id` header. This lets each user see "their own" transcription
history without requiring an account, while keeping the data model
ready for real authentication later: switching from `owner_token`
filtering to a real `user_id` ForeignKey would only require changes
in this one module plus the model field, not the rest of the app.
"""

from django.http import HttpRequest

DEVICE_ID_HEADER = "X-Device-Id"


def get_owner_token_from_headers(headers: dict) -> str | None:
    """
    Extract the device/owner token from raw ASGI-style headers
    (a list of (key: bytes, value: bytes) tuples), used by the
    WebSocket consumer's `scope["headers"]`.
    """
    for key, value in headers:
        if key.decode("utf-8").lower() == DEVICE_ID_HEADER.lower():
            return value.decode("utf-8")
    return None


def get_owner_token_from_request(request: HttpRequest) -> str | None:
    """
    Extract the device/owner token from a standard Django HTTP request
    (used by DRF views).
    """
    return request.headers.get(DEVICE_ID_HEADER)