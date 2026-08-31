import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  deleteTranscription,
  getTranscription,
  updateTranscription,
  type TranscriptionDetail,
} from '../api/transcriptions';
import { ApiError } from '../api/client';
import { formatDuration } from '../utils/formatTime';

function formatDate(isoString: string): string {
  return new Date(isoString).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function TranscriptDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [transcription, setTranscription] = useState<TranscriptionDetail | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editText, setEditText] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!id) return;
    let isMounted = true;

    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const data = await getTranscription(id!);
        if (isMounted) {
          setTranscription(data);
          setEditTitle(data.title);
          setEditText(data.full_text);
        }
      } catch (err) {
        if (isMounted) {
          setError(
            err instanceof ApiError
              ? err.message
              : 'Failed to load this transcription.',
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    load();
    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleSave = async () => {
    if (!id) return;
    setIsSaving(true);
    setError(null);
    try {
      const updated = await updateTranscription(id, {
        title: editTitle,
        full_text: editText,
      });
      setTranscription(updated);
      setIsEditing(false);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to save changes.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!id) return;
    const confirmed = window.confirm(
      'Are you sure you want to delete this transcription? This cannot be undone.',
    );
    if (!confirmed) return;

    setIsDeleting(true);
    setError(null);
    try {
      await deleteTranscription(id);
      navigate('/dashboard');
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete transcription.',
      );
      setIsDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">
        Loading…
      </div>
    );
  }

  if (error && !transcription) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!transcription) return null;

  return (
    <div className="flex flex-col gap-6">
      <button
        type="button"
        onClick={() => navigate('/dashboard')}
        className="self-start text-sm text-slate-500 hover:text-slate-700"
      >
        ← Back to History
      </button>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        {isEditing ? (
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            className="mb-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-xl font-bold focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        ) : (
          <h1 className="mb-4 text-xl font-bold text-slate-800">
            {transcription.title}
          </h1>
        )}

        <div className="mb-4 flex flex-wrap gap-3 text-xs text-slate-400">
          <span>{formatDate(transcription.created_at)}</span>
          <span>·</span>
          <span>{formatDuration(transcription.duration_seconds)}</span>
          <span>·</span>
          <span className="capitalize">{transcription.status}</span>
          {transcription.languages && transcription.languages.length > 0 && (
            <>
              <span>·</span>
              <span>{transcription.languages.join(', ')}</span>
            </>
          )}
        </div>

        {isEditing ? (
          <textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            rows={10}
            className="w-full rounded-lg border border-slate-300 p-3 text-base leading-relaxed focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        ) : (
          <p className="whitespace-pre-wrap text-base leading-relaxed text-slate-800">
            {transcription.full_text || (
              <em className="text-slate-400">Empty transcript</em>
            )}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        {isEditing ? (
          <>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {isSaving ? 'Saving…' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsEditing(false);
                setEditTitle(transcription.title);
                setEditText(transcription.full_text);
              }}
              disabled={isSaving}
              className="rounded-lg border border-slate-300 px-5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="rounded-lg border border-slate-300 px-5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Edit
          </button>
        )}
        <button
          type="button"
          onClick={handleDelete}
          disabled={isDeleting}
          className="rounded-lg border border-red-200 px-5 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
        >
          {isDeleting ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </div>
  );
}