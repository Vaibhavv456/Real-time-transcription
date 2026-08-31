"""
DRF views for the Transcription CRUD API.

All endpoints are scoped by an anonymous `owner_token` (see
ownership.py) rather than a real authenticated user, per the
project's no-login MVP decision. Every queryset is filtered so a
user can only ever see/edit/delete their own transcriptions.
"""

from rest_framework import status, viewsets
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from .models import Transcription
from .ownership import get_owner_token_from_request
from .serializers import TranscriptionDetailSerializer, TranscriptionListSerializer


class TranscriptionViewSet(viewsets.ModelViewSet):
    http_method_names = ["get", "put", "patch", "delete"]

    def get_serializer_class(self):
        if self.action == "list":
            return TranscriptionListSerializer
        return TranscriptionDetailSerializer

    def get_queryset(self):
        owner_token = get_owner_token_from_request(self.request)
        if not owner_token:
            return Transcription.objects.none()
        return Transcription.objects.filter(owner_token=owner_token)

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        owner_token = get_owner_token_from_request(request)
        if not owner_token:
            raise PermissionDenied(
                "Missing X-Device-Id header. This identifies your "
                "browser so you can access your own transcription history."
            )

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)