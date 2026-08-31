"""
REST URL routes for the transcriptions app.
"""

from rest_framework.routers import DefaultRouter

from .views import TranscriptionViewSet

router = DefaultRouter()
router.register(r"transcriptions", TranscriptionViewSet, basename="transcription")

urlpatterns = router.urls