import test from 'node:test';
import assert from 'node:assert/strict';
import type { AudioClipItem } from '../types/studio';
import {
  buildHistoryCsvExport,
  buildHistoryJsonExport,
  classifyTextSize,
  computeClipEfficiency,
  computeHistoryStats,
  escapeCsvCell,
  formatLongDuration,
} from './historyAnalytics';

function makeClip(overrides: Partial<AudioClipItem>): AudioClipItem {
  return {
    id: 'clip-1',
    mode: 'single',
    text: 'Olá mundo de teste.',
    voiceId: 'feminina-acolhedora',
    voiceName: 'Feminina Acolhedora',
    quality: 'studio',
    sampleRate: 24000,
    durationSeconds: 2.0,
    byteSize: 96044,
    latencyMs: 1200,
    createdAt: '2026-12-09T18:00:00.000Z',
    audioUrl: 'http://localhost:3000/api/v1/audio/clip-1',
    waveform: [0.2, 0.5],
    ...overrides,
  };
}

test('computeHistoryStats handles empty history cleanly without NaN', () => {
  const stats = computeHistoryStats([]);
  assert.equal(stats.totalClips, 0);
  assert.equal(stats.totalDurationSeconds, 0);
  assert.equal(stats.totalChars, 0);
  assert.equal(stats.avgLatencyMs, 0);
  assert.equal(stats.avgRealtimeFactor, 0);
  assert.equal(stats.bySizeBucket.length, 4);
});

test('classifyTextSize and computeHistoryStats aggregate multi-bucket scenarios accurately', () => {
  assert.equal(classifyTextSize(50), 'curto');
  assert.equal(classifyTextSize(250), 'medio');
  assert.equal(classifyTextSize(900), 'longo');
  assert.equal(classifyTextSize(2200), 'extenso');

  const clips: AudioClipItem[] = [
    makeClip({ id: 'c1', text: 'a'.repeat(100), durationSeconds: 5.0, latencyMs: 1000, quality: 'studio' }),
    makeClip({ id: 'c2', text: 'b'.repeat(300), durationSeconds: 15.0, latencyMs: 2000, quality: 'standard' }),
    makeClip({ id: 'c3', text: 'c'.repeat(1000), durationSeconds: 50.0, latencyMs: 4000, quality: 'studio' }),
    makeClip({ id: 'c4', text: 'd'.repeat(2000), durationSeconds: 100.0, latencyMs: 5000, quality: 'studio' }),
  ];

  const stats = computeHistoryStats(clips);
  assert.equal(stats.totalClips, 4);
  assert.equal(stats.totalChars, 3400);
  assert.equal(stats.avgChars, 850);
  assert.equal(stats.totalDurationSeconds, 170);
  assert.equal(stats.avgLatencyMs, 3000);
  assert.equal(stats.minLatencyMs, 1000);
  assert.equal(stats.maxLatencyMs, 5000);
  assert.equal(stats.p95LatencyMs, 5000);
  assert.equal(stats.studioCount, 3);
  assert.equal(stats.standardCount, 1);

  const curto = stats.bySizeBucket.find((b) => b.bucket === 'curto')!;
  const extenso = stats.bySizeBucket.find((b) => b.bucket === 'extenso')!;
  assert.equal(curto.count, 1);
  assert.equal(curto.avgMsPer100Chars, 1000);
  assert.equal(extenso.count, 1);
  assert.equal(extenso.avgMsPer100Chars, 250);
});

test('computeClipEfficiency calculates RTF and ms per 100 chars', () => {
  const eff = computeClipEfficiency(
    makeClip({ text: 'Olá! Este é um teste.', charCount: 200, durationSeconds: 10, latencyMs: 2500 })
  );
  assert.equal(eff.charCount, 200);
  assert.equal(eff.sizeBucket, 'medio');
  assert.equal(eff.msPer100Chars, 1250);
  assert.equal(eff.realtimeFactor, 0.25);
});

test('buildHistoryJsonExport includes summary and omits blobUrl', () => {
  const clip = makeClip({
    id: 'abc-1',
    scenarioLabel: 'URA Curta',
    blobUrl: 'blob:http://localhost:3000/secret',
  });
  const parsed = JSON.parse(buildHistoryJsonExport([clip]));
  assert.equal(parsed.source, 'VoxCPM2 Audio Efficiency Lab');
  assert.equal(parsed.summary.totalClips, 1);
  assert.equal(parsed.records.length, 1);
  assert.equal(parsed.records[0].scenarioLabel, 'URA Curta');
  assert.equal('blobUrl' in parsed.records[0], false);
  assert.equal('waveform' in parsed.records[0], false);
});

test('buildHistoryCsvExport includes UTF-8 BOM, quotes special chars, and neutralizes formula injection', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A5)'), `"'=SUM(A1:A5)"`.replace(/^"|"$/g, ''));
  assert.equal(escapeCsvCell('Olá, "mundo"'), '"Olá, ""mundo"""');

  const clip = makeClip({
    id: 'csv-1',
    scenarioLabel: '=CMD|calc',
    text: 'Linha 1, com vírgula\nLinha 2 "entre aspas"',
  });
  const csv = buildHistoryCsvExport([clip]);
  assert.ok(csv.startsWith('\uFEFFid,created_at,scenario_label,'));
  assert.ok(csv.includes("'=CMD|calc"));
  assert.ok(csv.includes('"Linha 1, com vírgula\nLinha 2 ""entre aspas"""'));
});

test('formatLongDuration formats seconds, minutes, and hours cleanly', () => {
  assert.equal(formatLongDuration(0), '0s');
  assert.equal(formatLongDuration(14.5), '14,5 s');
  assert.equal(formatLongDuration(125), '2m 05s');
  assert.equal(formatLongDuration(3660), '1h 01m');
});
