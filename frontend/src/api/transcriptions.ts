import { apiRequest } from './client';

export interface TranscriptionListItem {
  id: string;
  title: string;
  preview: string;
  status: 'recording' | 'completed' | 'error';
  languages: string[] | null;
  duration_seconds: number;
  created_at: string;
  updated_at: string;
}

export interface TranscriptSegment {
  id: string;
  sequence_number: number;
  text: string;
  is_final: boolean;
  language_code: string | null;
  created_at: string;
}

export interface TranscriptionDetail {
  id: string;
  title: string;
  full_text: string;
  status: 'recording' | 'completed' | 'error';
  languages: string[] | null;
  duration_seconds: number;
  started_at: string;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
  segments: TranscriptSegment[];
}

export function listTranscriptions(): Promise<TranscriptionListItem[]> {
  return apiRequest<TranscriptionListItem[]>('/api/transcriptions/');
}

export function getTranscription(id: string): Promise<TranscriptionDetail> {
  return apiRequest<TranscriptionDetail>(`/api/transcriptions/${id}/`);
}

export function updateTranscription(
  id: string,
  data: Partial<Pick<TranscriptionDetail, 'title' | 'full_text'>>,
): Promise<TranscriptionDetail> {
  return apiRequest<TranscriptionDetail>(`/api/transcriptions/${id}/`, {
    method: 'PATCH',
    body: data,
  });
}

export function deleteTranscription(id: string): Promise<void> {
  return apiRequest<void>(`/api/transcriptions/${id}/`, {
    method: 'DELETE',
  });
}