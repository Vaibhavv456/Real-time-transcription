from django.contrib import admin

from .models import Transcription, TranscriptSegment


class TranscriptSegmentInline(admin.TabularInline):
    model = TranscriptSegment
    extra = 0
    readonly_fields = ["id", "created_at"]


@admin.register(Transcription)
class TranscriptionAdmin(admin.ModelAdmin):
    list_display = [
        "id",
        "title",
        "owner_token",
        "status",
        "duration_seconds",
        "created_at",
    ]
    list_filter = ["status"]
    search_fields = ["title", "full_text", "owner_token"]
    inlines = [TranscriptSegmentInline]


@admin.register(TranscriptSegment)
class TranscriptSegmentAdmin(admin.ModelAdmin):
    list_display = ["id", "transcription", "sequence_number", "is_final"]