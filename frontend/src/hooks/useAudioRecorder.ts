import { useCallback, useEffect, useRef, useState } from 'react';

export type RecorderErrorCode =
  | 'PERMISSION_DENIED'
  | 'NO_MICROPHONE'
  | 'MIC_IN_USE'
  | 'UNSUPPORTED_BROWSER'
  | 'UNKNOWN';

export interface RecorderError {
  code: RecorderErrorCode;
  message: string;
}

interface UseAudioRecorderOptions {
  /**
   * Called every time a new chunk of 16kHz mono PCM16 audio is ready.
   * In Phase 2 this is unused by the UI (we just visualize levels),
   * but the hook already produces data in the exact shape Phase 3
   * needs to stream to the backend, so no rework will be needed later.
   */
  onAudioChunk?: (chunk: Int16Array) => void;
}

interface UseAudioRecorderReturn {
  isRecording: boolean;
  elapsedSeconds: number;
  audioLevel: number; // 0..1, smoothed, for UI meters
  error: RecorderError | null;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  clearError: () => void;
}

const TARGET_SAMPLE_RATE = 16000;

/**
 * Inline AudioWorklet processor source.
 *
 * We register this as a Blob URL instead of a separate .js file so that
 * the whole hook is self-contained and there's no separate static asset
 * to remember to deploy/copy. It runs on the audio rendering thread,
 * completely separate from the React/UI thread, which keeps capture
 * smooth even if the main thread is busy re-rendering.
 *
 * Responsibilities:
 *  - Receives Float32 audio frames from the microphone at whatever the
 *    hardware's native sample rate is (usually 44100 or 48000 Hz).
 *  - Downsamples to 16000 Hz (the rate Gemini's Live API expects).
 *  - Converts Float32 samples (-1.0..1.0) to 16-bit PCM integers.
 *  - Buffers ~100ms worth of samples, then posts them to the main thread.
 */
const WORKLET_SOURCE = `
class PcmRecorderProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetSampleRate = options.processorOptions.targetSampleRate;
    this.inputSampleRate = sampleRate; // global provided by AudioWorkletGlobalScope
    this.resampleRatio = this.inputSampleRate / this.targetSampleRate;
    this.buffer = [];
    this.samplesSinceLastFlush = 0;
    // Flush roughly every 100ms of *output* (post-downsample) audio.
    this.flushThreshold = Math.floor(this.targetSampleRate * 0.1);
    this.resampleCursor = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channelData = input[0]; // mono: first channel only
    if (!channelData) return true;

    for (let i = 0; i < channelData.length; i++) {
      this.resampleCursor += 1;
      if (this.resampleCursor >= this.resampleRatio) {
        this.resampleCursor -= this.resampleRatio;
        // Clamp to [-1, 1] then convert to 16-bit PCM range.
        const s = Math.max(-1, Math.min(1, channelData[i]));
        const pcm16 = s < 0 ? s * 0x8000 : s * 0x7fff;
        this.buffer.push(pcm16);
        this.samplesSinceLastFlush++;
      }
    }

    if (this.samplesSinceLastFlush >= this.flushThreshold) {
      const out = new Int16Array(this.buffer);
      this.port.postMessage(out, [out.buffer]);
      this.buffer = [];
      this.samplesSinceLastFlush = 0;
    }

    return true;
  }
}

registerProcessor('pcm-recorder-processor', PcmRecorderProcessor);
`;

function classifyGetUserMediaError(err: unknown): RecorderError {
  if (err instanceof DOMException) {
    switch (err.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return {
          code: 'PERMISSION_DENIED',
          message:
            'Microphone access was denied. Please allow microphone permissions in your browser settings and try again.',
        };
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return {
          code: 'NO_MICROPHONE',
          message:
            'No microphone was found. Please connect a microphone and try again.',
        };
      case 'NotReadableError':
      case 'TrackStartError':
        return {
          code: 'MIC_IN_USE',
          message:
            'Your microphone appears to be in use by another application. Please close other apps using it and try again.',
        };
      default:
        return {
          code: 'UNKNOWN',
          message: `Could not access the microphone (${err.name}). Please check your device and try again.`,
        };
    }
  }
  return {
    code: 'UNKNOWN',
    message: 'An unexpected error occurred while accessing the microphone.',
  };
}

export function useAudioRecorder(
  options: UseAudioRecorderOptions = {},
): UseAudioRecorderReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<RecorderError | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const timerRef = useRef<number | null>(null);
  const onAudioChunkRef = useRef(options.onAudioChunk);

  // Keep the latest callback without forcing re-creation of start/stop.
  useEffect(() => {
    onAudioChunkRef.current = options.onAudioChunk;
  }, [options.onAudioChunk]);

  const cleanup = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    workletNodeRef.current?.port.close();
    workletNodeRef.current?.disconnect();
    workletNodeRef.current = null;

    sourceNodeRef.current?.disconnect();
    sourceNodeRef.current = null;

    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      void audioContextRef.current.close();
    }
    audioContextRef.current = null;

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    setAudioLevel(0);
  }, []);

  const startRecording = useCallback(async () => {
    setError(null);

    if (
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof AudioWorklet === 'undefined'
    ) {
      setError({
        code: 'UNSUPPORTED_BROWSER',
        message:
          'Your browser does not support the required microphone APIs. Please use a recent version of Chrome, Edge, or Firefox.',
      });
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
    } catch (err) {
      setError(classifyGetUserMediaError(err));
      return;
    }

    try {
      streamRef.current = stream;
      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;

      const workletBlob = new Blob([WORKLET_SOURCE], {
        type: 'application/javascript',
      });
      const workletUrl = URL.createObjectURL(workletBlob);
      await audioContext.audioWorklet.addModule(workletUrl);
      URL.revokeObjectURL(workletUrl);

      const workletNode = new AudioWorkletNode(
        audioContext,
        'pcm-recorder-processor',
        {
          processorOptions: { targetSampleRate: TARGET_SAMPLE_RATE },
        },
      );
      workletNodeRef.current = workletNode;

      workletNode.port.onmessage = (event: MessageEvent<Int16Array>) => {
        const chunk = event.data;

        // Compute a simple RMS-based level for the UI meter (0..1).
        let sumSquares = 0;
        for (let i = 0; i < chunk.length; i++) {
          const normalized = chunk[i] / 0x8000;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / Math.max(chunk.length, 1));
        // Scale/clamp for a reasonably responsive meter.
        setAudioLevel(Math.min(1, rms * 4));

        onAudioChunkRef.current?.(chunk);
      };

      const sourceNode = audioContext.createMediaStreamSource(stream);
      sourceNodeRef.current = sourceNode;
      sourceNode.connect(workletNode);
      // Intentionally NOT connecting workletNode to audioContext.destination
      // — we don't want to play the mic input back out of the speakers.

      setElapsedSeconds(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);

      setIsRecording(true);
    } catch (err) {
      cleanup();
      setError({
        code: 'UNKNOWN',
        message:
          'Failed to initialize audio processing. Please reload the page and try again.',
      });
      // eslint-disable-next-line no-console
      console.error('Audio pipeline setup failed:', err);
    }
  }, [cleanup]);

  const stopRecording = useCallback(() => {
    cleanup();
    setIsRecording(false);
  }, [cleanup]);

  const clearError = useCallback(() => setError(null), []);

  // Safety net: ensure mic/tracks are released if the component unmounts
  // while still recording (e.g. user navigates away mid-session).
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    isRecording,
    elapsedSeconds,
    audioLevel,
    error,
    startRecording,
    stopRecording,
    clearError,
  };
}