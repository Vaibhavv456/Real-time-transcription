import { Link } from 'react-router-dom';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { useTranscriptionSocket } from '../hooks/useTranscriptionSocket';
import AudioLevelMeter from '../components/recorder/AudioLevelMeter';
import { formatDuration } from '../utils/formatTime';

export default function RecorderPage() {
  const {
    status,
    interimText,
    finalSegments,
    errorMessage: socketError,
    lastTranscriptionId,
    connectAndStart,
    sendAudioChunk,
    stopAndDisconnect,
  } = useTranscriptionSocket();

  const {
    isRecording,
    elapsedSeconds,
    audioLevel,
    error: micError,
    startRecording,
    stopRecording,
    clearError,
  } = useAudioRecorder({
    onAudioChunk: (chunk) => {
      sendAudioChunk(chunk);
    },
  });

  const handleStartClick = async () => {
    clearError();
    connectAndStart();
    await startRecording();
  };

  const handleStopClick = () => {
    stopRecording();
    stopAndDisconnect();
  };

  const error = micError?.message || socketError;
  const finalText = finalSegments.map((s) => s.text).join(' ');
  const hasStoppedWithContent =
    status === 'disconnected' && !isRecording && finalText.trim().length > 0;

  return (
    <div className="flex flex-col items-center gap-8 text-center">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">
          Real-Time Multilingual Transcriber
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Speak in Hindi, English, or both — mixed freely.
        </p>
      </div>

      <div className="flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-600">
        <span
          className={`inline-block h-2.5 w-2.5 rounded-full ${
            isRecording ? 'bg-red-500 animate-pulse' : 'bg-slate-400'
          }`}
        />
        {isRecording ? 'Listening…' : 'Idle'}
        {status === 'connecting' && ' (connecting…)'}
      </div>

      {error && (
        <div
          role="alert"
          className="w-full rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="min-h-[160px] w-full rounded-xl border border-slate-200 bg-white p-6 text-left shadow-sm">
        <p className="whitespace-pre-wrap text-lg leading-relaxed text-slate-800">
          {finalText}
          {interimText && (
            <span className="text-slate-400 italic"> {interimText}</span>
          )}
          {!finalText && !interimText && (
            <span className="text-slate-400">
              Your live transcription will appear here once you start
              recording…
            </span>
          )}
        </p>
      </div>

      {isRecording && (
        <div className="flex flex-col items-center gap-2">
          <AudioLevelMeter level={audioLevel} />
        </div>
      )}

      <div className="font-mono text-3xl tabular-nums text-slate-700">
        {formatDuration(elapsedSeconds)}
      </div>

      <div>
        {!isRecording ? (
          <button
            type="button"
            onClick={handleStartClick}
            className="rounded-full bg-brand-600 px-8 py-3 text-white font-semibold shadow-sm transition-colors hover:bg-brand-700"
          >
            Start Recording
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStopClick}
            className="rounded-full bg-red-600 px-8 py-3 text-white font-semibold shadow-sm transition-colors hover:bg-red-700"
          >
            Stop Recording
          </button>
        )}
      </div>

      {hasStoppedWithContent && lastTranscriptionId && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          ✓ Transcription saved.{' '}
          <Link
            to={`/transcripts/${lastTranscriptionId}`}
            className="font-semibold underline hover:no-underline"
          >
            View details
          </Link>{' '}
          or check the{' '}
          <Link to="/dashboard" className="font-semibold underline hover:no-underline">
            History
          </Link>{' '}
          tab.
        </div>
      )}
    </div>
  );
}