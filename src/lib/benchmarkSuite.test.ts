import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyTextSize } from './historyAnalytics';
import {
  buildBenchmarkCsvReport,
  buildBenchmarkJsonReport,
  computeBenchmarkSummary,
  createCustomBenchmarkCase,
  expandBenchmarkQueue,
  getPresetCaseIds,
  LEGAL_BENCHMARK_CASES,
  type BenchmarkJob,
} from './benchmarkSuite';

test('all built-in legal benchmark cases match their declared size buckets', () => {
  assert.ok(LEGAL_BENCHMARK_CASES.length >= 6);
  const buckets = new Set<string>();
  for (const item of LEGAL_BENCHMARK_CASES) {
    const actualBucket = classifyTextSize(item.text.trim().length);
    assert.equal(
      actualBucket,
      item.sizeBucket,
      `Expected "${item.id}" (${item.text.trim().length} chars) to belong to "${item.sizeBucket}", got "${actualBucket}"`
    );
    buckets.add(item.sizeBucket);
  }
  assert.deepEqual([...buckets].sort(), ['curto', 'extenso', 'longo', 'medio']);
});

test('expandBenchmarkQueue handles single quality, compare mode, and repetitions', () => {
  const subset = LEGAL_BENCHMARK_CASES.slice(0, 3);

  const single = expandBenchmarkQueue(subset, { qualityStrategy: 'studio', repetitions: 1 });
  assert.equal(single.length, 3);
  assert.ok(single.every((j) => j.quality === 'studio' && j.status === 'pending'));

  const compared = expandBenchmarkQueue(subset, { qualityStrategy: 'compare', repetitions: 2 });
  assert.equal(compared.length, 12);
  assert.equal(compared.filter((j) => j.quality === 'studio').length, 6);
  assert.equal(compared.filter((j) => j.quality === 'standard').length, 6);
});

test('getPresetCaseIds and createCustomBenchmarkCase classify accurately', () => {
  const custom = createCustomBenchmarkCase('Sustentação teste', 'A'.repeat(650));
  assert.equal(custom.sizeBucket, 'longo');
  assert.equal(custom.category, 'Personalizado');

  const allCases = [...LEGAL_BENCHMARK_CASES, custom];
  assert.equal(getPresetCaseIds('tres-faixas', allCases).length, 3);
  assert.equal(getPresetCaseIds('suite-completa', allCases).length, allCases.length);
  assert.ok(getPresetCaseIds('discursos-juridicos', allCases).includes(custom.id));
});

test('computeBenchmarkSummary aggregates tier, quality, latency, and RTF metrics accurately', () => {
  const jobs: BenchmarkJob[] = [
    {
      jobId: 'j1',
      caseId: 'c1',
      title: 'URA Curta',
      category: 'Atendimento ao Cliente',
      sizeBucket: 'curto',
      text: 'A'.repeat(100),
      charCount: 100,
      wordCount: 18,
      quality: 'studio',
      repetition: 1,
      status: 'completed',
      durationSeconds: 5,
      byteSize: 240044,
      latencyMs: 2000,
      msPer100Chars: 2000,
      realtimeFactor: 0.4,
    },
    {
      jobId: 'j2',
      caseId: 'c2',
      title: 'Discurso Longo',
      category: 'Discurso Jurídico',
      sizeBucket: 'longo',
      text: 'B'.repeat(1000),
      charCount: 1000,
      wordCount: 160,
      quality: 'studio',
      repetition: 1,
      status: 'completed',
      durationSeconds: 50,
      byteSize: 2400044,
      latencyMs: 6000,
      msPer100Chars: 600,
      realtimeFactor: 0.12,
    },
    {
      jobId: 'j3',
      caseId: 'c2',
      title: 'Discurso Longo',
      category: 'Discurso Jurídico',
      sizeBucket: 'longo',
      text: 'B'.repeat(1000),
      charCount: 1000,
      wordCount: 160,
      quality: 'standard',
      repetition: 1,
      status: 'completed',
      durationSeconds: 50,
      byteSize: 2400044,
      latencyMs: 3000,
      msPer100Chars: 300,
      realtimeFactor: 0.06,
    },
    {
      jobId: 'j4',
      caseId: 'c3',
      title: 'Falha simulada',
      category: 'Andamento Processual',
      sizeBucket: 'medio',
      text: 'C'.repeat(300),
      charCount: 300,
      wordCount: 50,
      quality: 'studio',
      repetition: 1,
      status: 'error',
      errorMessage: 'Timeout',
    },
  ];

  const summary = computeBenchmarkSummary(jobs);
  assert.equal(summary.totalJobs, 4);
  assert.equal(summary.completedJobs, 3);
  assert.equal(summary.failedJobs, 1);
  assert.equal(summary.totalChars, 2100);
  assert.equal(summary.totalDurationSeconds, 105);
  assert.equal(summary.minLatencyMs, 2000);
  assert.equal(summary.maxLatencyMs, 6000);
  assert.equal(summary.avgLatencyMs, 3667);
  assert.equal(summary.byQuality.length, 2);

  const longoTier = summary.byTier.find((t) => t.bucket === 'longo')!;
  assert.equal(longoTier.completedCount, 2);
  assert.equal(longoTier.avgLatencyMs, 4500);
  assert.equal(longoTier.avgMsPer100Chars, 450);

  const medioTier = summary.byTier.find((t) => t.bucket === 'medio')!;
  assert.equal(medioTier.failedCount, 1);
  assert.match(summary.insight, /Rápida reduziu a latência/);
});

test('benchmark JSON and CSV exports omit blobUrl and neutralize CSV formula injection', () => {
  const jobs: BenchmarkJob[] = [
    {
      jobId: 'j-csv',
      caseId: 'c-csv',
      title: '=HYPERLINK("http://evil")',
      category: 'Personalizado',
      sizeBucket: 'curto',
      text: 'Olá escritório',
      charCount: 14,
      wordCount: 2,
      quality: 'studio',
      repetition: 1,
      status: 'completed',
      durationSeconds: 1.5,
      latencyMs: 900,
      clientRoundtripMs: 940,
      msPer100Chars: 6429,
      charsPerSecond: 9.3,
      realtimeFactor: 0.6,
      byteSize: 72044,
      clipId: 'clip-1',
      blobUrl: 'blob:http://localhost:3000/secret',
    },
  ];

  const json = buildBenchmarkJsonReport(
    {
      voiceId: 'feminina-acolhedora',
      voiceName: 'Feminina Acolhedora',
      qualityStrategy: 'studio',
      repetitions: 1,
      pace: 'natural',
      expressiveness: 'equilibrada',
    },
    jobs,
    1200
  );
  assert.equal(json.includes('blobUrl'), false);
  const parsed = JSON.parse(json);
  assert.equal(parsed.summary.completedJobs, 1);
  assert.equal(parsed.wallClockMs, 1200);

  const csv = buildBenchmarkCsvReport(jobs);
  assert.ok(csv.startsWith('\uFEFFjob_id,'));
  assert.ok(csv.includes(`"'=HYPERLINK(""http://evil"")"`));
});
