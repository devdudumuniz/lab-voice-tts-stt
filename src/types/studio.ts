export type ActiveSection = 'studio' | 'benchmark' | 'voices' | 'api' | 'history';

export type StudioMode = 'single' | 'dialogue' | 'batch';

export interface AudioClipItem {
  id: string;
  mode: StudioMode;
  text: string;
  scenarioLabel?: string;
  voiceId: string;
  voiceName: string;
  quality: 'studio' | 'standard';
  pace?: 'calmo' | 'natural' | 'dinamico';
  expressiveness?: 'suave' | 'equilibrada' | 'expressiva';
  charCount?: number;
  sampleRate: number;
  durationSeconds: number;
  byteSize: number;
  latencyMs: number;
  createdAt: string;
  audioUrl: string;
  blobUrl?: string;
  waveform: number[];
}

export interface BatchSegmentDraft {
  id: string;
  voiceId: string;
  text: string;
}
