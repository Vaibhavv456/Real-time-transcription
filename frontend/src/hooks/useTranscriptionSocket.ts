import { useCallback, useEffect, useRef, useState } from 'react';
import { getDeviceId } from '../utils/deviceId';

export interface TranscriptSegment {
  text: string;
  languageCode: string | null;
}

interface ServerMessage {
  type: 'ready' | 'interim' | 'final' | 'error' | 'stopped';
  text?: string;
  languageCode?: string | null;
  code?: string;
  message?: string;
  transcriptionId?: string | null;
}

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';

interface UseTranscriptionSocketReturn {
  status: ConnectionStatus;
  interimText: string;
  finalSegments: TranscriptSegment[];
  errorMessage: string | null;
  lastTranscriptionId: string | null;
  connectAndStart: () => void;
  sendAudioChunk: (chunk: Int16Array) => void;
  stopAndDisconnect: () => void;
}

const WS_BASE_URL =
  (import.meta.env.VITE_WS_BASE_URL as string) || 'ws://localhost:8000';

export function useTranscriptionSocket(): UseTranscriptionSocketReturn {
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [interimText, setInterimText] = useState('');
  const [finalSegments, setFinalSegments] = useState<TranscriptSegment[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastTranscriptionId, setLastTranscriptionId] = useState<
    string | null
  >(null);

  const socketRef = useRef<WebSocket | null>(null);

  const connectAndStart = useCallback(() => {
    setErrorMessage(null);
    setInterimText('');
    setFinalSegments([]);
    setLastTranscriptionId(null);
    setStatus('connecting');

    const deviceId = getDeviceId();
    const ws = new WebSocket(
      `${WS_BASE_URL}/ws/transcribe/?device_id=${encodeURIComponent(deviceId)}`,
    );
    ws.binaryType = 'arraybuffer';
    socketRef.current = ws;

    ws.onopen = () => {
      // Connection established; wait for the server's "ready" message
      // before actually sending "start", so we don't race the consumer.
    };

    ws.onmessage = (event) => {
      let data: ServerMessage;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }

      switch (data.type) {
        case 'ready':
          setStatus('connected');
          ws.send(JSON.stringify({ type: 'start' }));
          break;
        case 'interim':
          setInterimText(data.text ?? '');
          break;
        case 'final':
          setFinalSegments((prev) => [
            ...prev,
            { text: data.text ?? '', languageCode: data.languageCode ?? null },
          ]);
          setInterimText('');
          break;
        case 'error':
          setErrorMessage(data.message ?? 'An unknown error occurred.');
          setStatus('error');
          break;
        case 'stopped':
          setLastTranscriptionId(data.transcriptionId ?? null);
          setStatus('disconnected');
          break;
      }
    };

    ws.onerror = () => {
      setErrorMessage(
        'Connection to the transcription service failed. Please check your network and try again.',
      );
      setStatus('error');
    };

    ws.onclose = () => {
      setStatus((prev) => (prev === 'error' ? prev : 'disconnected'));
    };
  }, []);

  const sendAudioChunk = useCallback((chunk: Int16Array) => {
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(chunk.buffer);
    }
  }, []);

  const stopAndDisconnect = useCallback(() => {
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'stop' }));
      ws.close();
    }
    socketRef.current = null;

    // Promote any stranded interim text to final so nothing is lost
    // and the UI doesn't show italic/gray text after recording stops.
    setInterimText((currentInterim) => {
      if (currentInterim.trim()) {
        setFinalSegments((prev) => [
          ...prev,
          { text: currentInterim, languageCode: null },
        ]);
      }
      return '';
    });
  }, []);

  useEffect(() => {
    return () => {
      socketRef.current?.close();
    };
  }, []);

  return {
    status,
    interimText,
    finalSegments,
    errorMessage,
    lastTranscriptionId,
    connectAndStart,
    sendAudioChunk,
    stopAndDisconnect,
  };
}