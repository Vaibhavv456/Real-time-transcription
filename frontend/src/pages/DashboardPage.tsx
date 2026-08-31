import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  listTranscriptions,
  type TranscriptionListItem,
} from '../api/transcriptions';
import { ApiError } from '../api/client';
import { formatDuration } from '../utils/formatTime';

function formatDate(isoString: string): string {
  return new Date(isoString).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

const statusStyles: Record<string, string> = {
  completed: 'bg-green-100 text-green-700',
  recording: 'bg-amber-100 text-amber-700',
  error: 'bg-red-100 text-red-700',
};

export default function DashboardPage() {
  const [transcriptions, setTranscriptions] = useState<
    TranscriptionListItem[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let isMounted = true;

    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const data = await listTranscriptions();
        if (isMounted) setTranscriptions(data);
      } catch (err) {
        if (isMounted) {
          setError(
            err instanceof ApiError
              ? err.message
              : 'Failed to load transcription history. Please try again.',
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
  }, []);

  const filtered = transcriptions.filter((t) =>
    (t.title + ' ' + t.preview)
      .toLowerCase()
      .includes(searchQuery.toLowerCase()),
  );

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold text-slate-800">
          Transcription History
        </h1>
        <input
          type="text"
          placeholder="Search transcripts…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 sm:w-64"
        />
      </div>

      {isLoading && (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">
          Loading your transcriptions…
        </div>
      )}

      {error && !isLoading && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {!isLoading && !error && filtered.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
          <p className="mb-2 font-medium">
            {transcriptions.length === 0
              ? 'No transcriptions yet'
              : 'No transcriptions match your search'}
          </p>
          <p className="text-sm">
            Go to the <Link to="/" className="text-brand-600 underline">Record</Link> tab to
            create your first transcription.
          </p>
        </div>
      )}

      {!isLoading && !error && filtered.length > 0 && (
        <ul className="space-y-3">
          {filtered.map((t) => (
            <li key={t.id}>
              <Link
                to={`/transcripts/${t.id}`}
                className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="truncate font-semibold text-slate-800">
                    {t.title}
                  </h2>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                      statusStyles[t.status] || 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {t.status}
                  </span>
                </div>
                <p className="mb-3 line-clamp-2 text-sm text-slate-600">
                  {t.preview || <em className="text-slate-400">Empty transcript</em>}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                  <span>{formatDate(t.created_at)}</span>
                  <span>·</span>
                  <span>{formatDuration(t.duration_seconds)}</span>
                  {t.languages && t.languages.length > 0 && (
                    <>
                      <span>·</span>
                      <span>{t.languages.join(', ')}</span>
                    </>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-6 text-xs text-slate-400">
        History shown here is scoped to this browser (no login required).
      </p>
    </div>
  );
}