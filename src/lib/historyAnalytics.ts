import type { AudioClipItem } from '../types/studio';

export type TextSizeBucket = 'curto' | 'medio' | 'longo' | 'extenso';

export interface BucketMeta {
  id: TextSizeBucket;
  label: string;
  rangeLabel: string;
  hint: string;
}

export const TEXT_SIZE_BUCKETS: BucketMeta[] = [
  { id: 'curto', label: 'Curto', rangeLabel: '1–150 chars', hint: 'URA, avisos e comandos rápidos' },
  { id: 'medio', label: 'Médio', rangeLabel: '151–500 chars', hint: 'Atendimento e mensagens completas' },
  { id: 'longo', label: 'Longo', rangeLabel: '501–1.500 chars', hint: 'Narrações, aulas e podcasts' },
  { id: 'extenso', label: 'Extenso', rangeLabel: '1.501–4.000 chars', hint: 'Artigos e roteiros extensos' },
];

export interface ClipEfficiencyMetrics {
  charCount: number;
  wordCount: number;
  sizeBucket: TextSizeBucket;
  msPer100Chars: number;
  charsPerSecond: number;
  realtimeFactor: number;
}

export interface SizeBucketStats {
  bucket: TextSizeBucket;
  label: string;
  rangeLabel: string;
  count: number;
  totalChars: number;
  totalDurationSeconds: number;
  avgLatencyMs: number;
  avgMsPer100Chars: number;
  avgRealtimeFactor: number;
}

export interface HistoryStats {
  totalClips: number;
  totalDurationSeconds: number;
  avgDurationSeconds: number;
  totalChars: number;
  avgChars: number;
  totalWords: number;
  totalBytes: number;
  avgLatencyMs: number;
  minLatencyMs: number;
  maxLatencyMs: number;
  p95LatencyMs: number;
  avgMsPer100Chars: number;
  avgRealtimeFactor: number;
  bySizeBucket: SizeBucketStats[];
  studioCount: number;
  standardCount: number;
}

export function classifyTextSize(charCount: number): TextSizeBucket {
  if (charCount <= 150) return 'curto';
  if (charCount <= 500) return 'medio';
  if (charCount <= 1500) return 'longo';
  return 'extenso';
}

export function getBucketLabel(bucket: TextSizeBucket): string {
  return TEXT_SIZE_BUCKETS.find((b) => b.id === bucket)?.label ?? 'Curto';
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function computeClipEfficiency(clip: AudioClipItem): ClipEfficiencyMetrics {
  const charCount = typeof clip.charCount === 'number' && clip.charCount >= 0
    ? clip.charCount
    : clip.text.length;
  const wordCount = countWords(clip.text);
  const sizeBucket = classifyTextSize(charCount);
  const msPer100Chars = charCount > 0 ? Math.round((clip.latencyMs / charCount) * 100) : 0;
  const charsPerSecond =
    clip.durationSeconds > 0 ? Number((charCount / clip.durationSeconds).toFixed(1)) : 0;
  const realtimeFactor =
    clip.durationSeconds > 0
      ? Number((clip.latencyMs / 1000 / clip.durationSeconds).toFixed(2))
      : 0;

  return {
    charCount,
    wordCount,
    sizeBucket,
    msPer100Chars,
    charsPerSecond,
    realtimeFactor,
  };
}

function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, Math.ceil(sortedAsc.length * p) - 1));
  return sortedAsc[idx];
}

export function computeHistoryStats(clips: AudioClipItem[]): HistoryStats {
  if (clips.length === 0) {
    return {
      totalClips: 0,
      totalDurationSeconds: 0,
      avgDurationSeconds: 0,
      totalChars: 0,
      avgChars: 0,
      totalWords: 0,
      totalBytes: 0,
      avgLatencyMs: 0,
      minLatencyMs: 0,
      maxLatencyMs: 0,
      p95LatencyMs: 0,
      avgMsPer100Chars: 0,
      avgRealtimeFactor: 0,
      bySizeBucket: TEXT_SIZE_BUCKETS.map((meta) => ({
        bucket: meta.id,
        label: meta.label,
        rangeLabel: meta.rangeLabel,
        count: 0,
        totalChars: 0,
        totalDurationSeconds: 0,
        avgLatencyMs: 0,
        avgMsPer100Chars: 0,
        avgRealtimeFactor: 0,
      })),
      studioCount: 0,
      standardCount: 0,
    };
  }

  let totalDurationSeconds = 0;
  let totalChars = 0;
  let totalWords = 0;
  let totalBytes = 0;
  let totalLatencyMs = 0;
  let studioCount = 0;
  let standardCount = 0;
  const latencies: number[] = [];

  const bucketAcc = new Map<
    TextSizeBucket,
    { count: number; totalChars: number; totalDuration: number; totalLatency: number }
  >(
    TEXT_SIZE_BUCKETS.map((b) => [
      b.id,
      { count: 0, totalChars: 0, totalDuration: 0, totalLatency: 0 },
    ])
  );

  for (const clip of clips) {
    const eff = computeClipEfficiency(clip);
    const duration = Number.isFinite(clip.durationSeconds) ? Math.max(0, clip.durationSeconds) : 0;
    const latency = Number.isFinite(clip.latencyMs) ? Math.max(0, clip.latencyMs) : 0;
    const bytes = Number.isFinite(clip.byteSize) ? Math.max(0, clip.byteSize) : 0;

    totalDurationSeconds += duration;
    totalChars += eff.charCount;
    totalWords += eff.wordCount;
    totalBytes += bytes;
    totalLatencyMs += latency;
    latencies.push(latency);

    if (clip.quality === 'standard') {
      standardCount += 1;
    } else {
      studioCount += 1;
    }

    const acc = bucketAcc.get(eff.sizeBucket)!;
    acc.count += 1;
    acc.totalChars += eff.charCount;
    acc.totalDuration += duration;
    acc.totalLatency += latency;
  }

  latencies.sort((a, b) => a - b);

  const bySizeBucket: SizeBucketStats[] = TEXT_SIZE_BUCKETS.map((meta) => {
    const acc = bucketAcc.get(meta.id)!;
    return {
      bucket: meta.id,
      label: meta.label,
      rangeLabel: meta.rangeLabel,
      count: acc.count,
      totalChars: acc.totalChars,
      totalDurationSeconds: Number(acc.totalDuration.toFixed(2)),
      avgLatencyMs: acc.count > 0 ? Math.round(acc.totalLatency / acc.count) : 0,
      avgMsPer100Chars:
        acc.totalChars > 0 ? Math.round((acc.totalLatency / acc.totalChars) * 100) : 0,
      avgRealtimeFactor:
        acc.totalDuration > 0
          ? Number((acc.totalLatency / 1000 / acc.totalDuration).toFixed(2))
          : 0,
    };
  });

  return {
    totalClips: clips.length,
    totalDurationSeconds: Number(totalDurationSeconds.toFixed(2)),
    avgDurationSeconds: Number((totalDurationSeconds / clips.length).toFixed(2)),
    totalChars,
    avgChars: Math.round(totalChars / clips.length),
    totalWords,
    totalBytes,
    avgLatencyMs: Math.round(totalLatencyMs / clips.length),
    minLatencyMs: latencies[0] ?? 0,
    maxLatencyMs: latencies[latencies.length - 1] ?? 0,
    p95LatencyMs: Math.round(percentile(latencies, 0.95)),
    avgMsPer100Chars: totalChars > 0 ? Math.round((totalLatencyMs / totalChars) * 100) : 0,
    avgRealtimeFactor:
      totalDurationSeconds > 0
        ? Number((totalLatencyMs / 1000 / totalDurationSeconds).toFixed(2))
        : 0,
    bySizeBucket,
    studioCount,
    standardCount,
  };
}

export function formatLongDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
  if (seconds < 60) return `${seconds.toFixed(1).replace('.', ',')} s`;
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  if (mins < 60) return `${mins}m ${String(rem).padStart(2, '0')}s`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hours}h ${String(remMins).padStart(2, '0')}m`;
}

export function buildHistoryJsonExport(clips: AudioClipItem[]): string {
  const summary = computeHistoryStats(clips);
  const records = clips.map((clip) => {
    const eff = computeClipEfficiency(clip);
    return {
      id: clip.id,
      createdAt: clip.createdAt,
      scenarioLabel: clip.scenarioLabel || null,
      mode: clip.mode,
      voiceId: clip.voiceId,
      voiceName: clip.voiceName,
      quality: clip.quality,
      pace: clip.pace || 'natural',
      expressiveness: clip.expressiveness || 'equilibrada',
      sizeBucket: eff.sizeBucket,
      charCount: eff.charCount,
      wordCount: eff.wordCount,
      durationSeconds: clip.durationSeconds,
      latencyMs: clip.latencyMs,
      msPer100Chars: eff.msPer100Chars,
      charsPerSecond: eff.charsPerSecond,
      realtimeFactor: eff.realtimeFactor,
      byteSize: clip.byteSize,
      sampleRate: clip.sampleRate,
      audioUrl: clip.audioUrl,
      text: clip.text,
    };
  });

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      source: 'VoxCPM2 Audio Efficiency Lab',
      summary,
      records,
    },
    null,
    2
  );
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (typeof value === 'string' && FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const CSV_HEADERS = [
  'id',
  'created_at',
  'scenario_label',
  'mode',
  'voice_id',
  'voice_name',
  'quality',
  'pace',
  'expressiveness',
  'size_bucket',
  'char_count',
  'word_count',
  'duration_seconds',
  'latency_ms',
  'ms_per_100_chars',
  'chars_per_second',
  'realtime_factor',
  'byte_size',
  'sample_rate',
  'audio_url',
  'text',
];

export function buildHistoryCsvExport(clips: AudioClipItem[]): string {
  const rows = [CSV_HEADERS.join(',')];

  for (const clip of clips) {
    const eff = computeClipEfficiency(clip);
    const values = [
      clip.id,
      clip.createdAt,
      clip.scenarioLabel ?? '',
      clip.mode,
      clip.voiceId,
      clip.voiceName,
      clip.quality,
      clip.pace ?? 'natural',
      clip.expressiveness ?? 'equilibrada',
      eff.sizeBucket,
      eff.charCount,
      eff.wordCount,
      clip.durationSeconds,
      clip.latencyMs,
      eff.msPer100Chars,
      eff.charsPerSecond,
      eff.realtimeFactor,
      clip.byteSize,
      clip.sampleRate,
      clip.audioUrl,
      clip.text,
    ];
    rows.push(values.map(escapeCsvCell).join(','));
  }

  // UTF-8 BOM for seamless PT-BR accent decoding in Excel and Sheets
  return `\uFEFF${rows.join('\r\n')}`;
}
