import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatByteSize, formatDuration } from '../lib/audioUtils';
import {
  buildBenchmarkCsvReport,
  buildBenchmarkJsonReport,
  computeBenchmarkSummary,
  createCustomBenchmarkCase,
  expandBenchmarkQueue,
  getPresetCaseIds,
  LEGAL_BENCHMARK_CASES,
  type BenchmarkJob,
  type BenchmarkPresetId,
  type BenchmarkQualityStrategy,
  type BenchmarkRunOptions,
  type BenchmarkTestCase,
} from '../lib/benchmarkSuite';
import {
  classifyTextSize,
  countWords,
  formatLongDuration,
  getBucketLabel,
} from '../lib/historyAnalytics';
import {
  MAX_TEXT_LENGTH,
  type ExpressivenessPreset,
  type PacePreset,
} from '../lib/ttsConfig';
import type { VoiceProfile } from '../lib/voices';
import type { AudioClipItem } from '../types/studio';

interface BenchmarkViewProps {
  voices: VoiceProfile[];
  selectedVoice: VoiceProfile;
  onSelectVoiceId: (id: string) => void;
  onRegisterClip: (clip: AudioClipItem) => void;
  onOpenClipInStudio: (clip: AudioClipItem) => void;
  onGoToHistory: () => void;
}

function base64ToBlobUrl(base64: string, mimeType = 'audio/wav'): string {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BenchmarkView({
  voices,
  selectedVoice,
  onSelectVoiceId,
  onRegisterClip,
  onOpenClipInStudio,
  onGoToHistory,
}: BenchmarkViewProps) {
  const [cases, setCases] = useState<BenchmarkTestCase[]>(LEGAL_BENCHMARK_CASES);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    getPresetCaseIds('padrao-quatro', LEGAL_BENCHMARK_CASES)
  );
  const [activePreset, setActivePreset] = useState<BenchmarkPresetId | 'custom'>('padrao-quatro');
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);

  // Custom case creation form
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customText, setCustomText] = useState('');
  const [customFormError, setCustomFormError] = useState<string | null>(null);

  // Run configuration
  const [qualityStrategy, setQualityStrategy] = useState<BenchmarkQualityStrategy>('studio');
  const [repetitions, setRepetitions] = useState<1 | 2 | 3>(1);
  const [pace, setPace] = useState<PacePreset>('natural');
  const [expressiveness, setExpressiveness] = useState<ExpressivenessPreset>('equilibrada');
  const [delayMs, setDelayMs] = useState<0 | 1500 | 3000>(1500);

  // Execution state
  const [jobs, setJobs] = useState<BenchmarkJob[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [wallClockMs, setWallClockMs] = useState(0);
  const [exportedKind, setExportedKind] = useState<'json' | 'csv' | null>(null);

  // Inline audio playback state for completed benchmark items
  const [playingJobId, setPlayingJobId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cancelRequestedRef = useRef(false);
  const clipsByJobIdRef = useRef<Map<string, AudioClipItem>>(new Map());

  useEffect(() => {
    return () => {
      cancelRequestedRef.current = true;
      abortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const selectedCases = useMemo(
    () => cases.filter((c) => selectedIds.includes(c.id)),
    [cases, selectedIds]
  );

  const plannedQueue = useMemo(
    () => expandBenchmarkQueue(selectedCases, { qualityStrategy, repetitions }),
    [selectedCases, qualityStrategy, repetitions]
  );

  const plannedTotalChars = useMemo(
    () => plannedQueue.reduce((sum, job) => sum + job.charCount, 0),
    [plannedQueue]
  );

  const summary = useMemo(() => computeBenchmarkSummary(jobs), [jobs]);

  const currentRunningJob = useMemo(
    () => jobs.find((j) => j.status === 'running') ?? null,
    [jobs]
  );

  const processedCount = summary.completedJobs + summary.failedJobs + summary.cancelledJobs;
  const progressPct =
    jobs.length > 0 ? Math.min(100, Math.round((processedCount / jobs.length) * 100)) : 0;

  const activeTiers = useMemo(
    () => summary.byTier.filter((t) => t.completedCount > 0),
    [summary.byTier]
  );
  const maxTierLatency = useMemo(
    () => Math.max(1, ...activeTiers.map((t) => t.avgLatencyMs)),
    [activeTiers]
  );

  const handleApplyPreset = (preset: BenchmarkPresetId) => {
    if (isRunning) return;
    setActivePreset(preset);
    setSelectedIds(getPresetCaseIds(preset, cases));
    setRunError(null);
  };

  const handleToggleCase = (id: string) => {
    if (isRunning) return;
    setActivePreset('custom');
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setRunError(null);
  };

  const handleAddCustomCase = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedText = customText.trim();
    if (!trimmedText) {
      setCustomFormError('Cole ou digite o texto jurídico para adicionar ao lote.');
      return;
    }
    if (trimmedText.length > MAX_TEXT_LENGTH) {
      setCustomFormError(`O texto excede o limite de ${MAX_TEXT_LENGTH} caracteres.`);
      return;
    }
    const created = createCustomBenchmarkCase(customTitle, trimmedText);
    setCases((prev) => [...prev, created]);
    setSelectedIds((prev) => [...prev, created.id]);
    setActivePreset('custom');
    setCustomTitle('');
    setCustomText('');
    setCustomFormError(null);
    setShowCustomForm(false);
  };

  const handleRemoveCustomCase = (id: string) => {
    if (isRunning) return;
    setCases((prev) => prev.filter((c) => c.id !== id));
    setSelectedIds((prev) => prev.filter((item) => item !== id));
  };

  const handleStopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingJobId(null);
  };

  const handleTogglePlayJob = async (job: BenchmarkJob) => {
    const src = job.blobUrl || job.audioUrl;
    if (!src) return;

    if (playingJobId === job.jobId) {
      handleStopAudio();
      return;
    }

    handleStopAudio();
    const audio = new Audio(src);
    audioRef.current = audio;
    setPlayingJobId(job.jobId);
    audio.onended = () => {
      setPlayingJobId(null);
      audioRef.current = null;
    };
    audio.onerror = () => {
      setPlayingJobId(null);
      audioRef.current = null;
    };
    await audio.play().catch(() => {
      setPlayingJobId(null);
    });
  };

  const handleStopBenchmark = () => {
    cancelRequestedRef.current = true;
    abortRef.current?.abort();
  };

  const sleepWithAbort = (ms: number, signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      if (ms <= 0) {
        resolve();
        return;
      }
      const id = window.setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        window.clearTimeout(id);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal.addEventListener('abort', onAbort, { once: true });
    });

  const executeJobList = async (queueToRun: BenchmarkJob[], isRetrySubset = false) => {
    handleStopAudio();
    setRunError(null);
    setIsRunning(true);
    if (!isRetrySubset) {
      setWallClockMs(0);
      clipsByJobIdRef.current.clear();
      setJobs(queueToRun.map((j) => ({ ...j, status: 'pending' as const, errorMessage: undefined })));
    } else {
      const retryIds = new Set(queueToRun.map((j) => j.jobId));
      setJobs((prev) =>
        prev.map((item) =>
          retryIds.has(item.jobId)
            ? { ...item, status: 'pending' as const, errorMessage: undefined }
            : item
        )
      );
    }
    cancelRequestedRef.current = false;

    const runStartedAt = Date.now();
    const timer = window.setInterval(() => {
      setWallClockMs(Date.now() - runStartedAt);
    }, 250);

    try {
      for (let idx = 0; idx < queueToRun.length; idx++) {
        const job = queueToRun[idx];

        if (cancelRequestedRef.current) {
          const remainingIds = new Set(queueToRun.slice(idx).map((j) => j.jobId));
          setJobs((prev) =>
            prev.map((item) =>
              remainingIds.has(item.jobId) && item.status === 'pending'
                ? { ...item, status: 'cancelled' }
                : item
            )
          );
          break;
        }

        if (idx > 0 && delayMs > 0) {
          const pauseController = new AbortController();
          abortRef.current = pauseController;
          try {
            await sleepWithAbort(delayMs, pauseController.signal);
          } catch {
            const remainingIds = new Set(queueToRun.slice(idx).map((j) => j.jobId));
            setJobs((prev) =>
              prev.map((item) =>
                remainingIds.has(item.jobId) && item.status === 'pending'
                  ? { ...item, status: 'cancelled' }
                  : item
              )
            );
            break;
          }
        }

        setJobs((prev) =>
          prev.map((item) => (item.jobId === job.jobId ? { ...item, status: 'running' } : item))
        );

        const controller = new AbortController();
        abortRef.current = controller;
        const reqStartedAt = performance.now();

        try {
          const response = await fetch('/api/v1/audio/speech', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              mode: 'single',
              text: job.text,
              voice: selectedVoice.id,
              baseVoice: selectedVoice.prebuiltVoice,
              voiceDesign: selectedVoice.isCustom ? selectedVoice.defaultStyle : undefined,
              quality: job.quality,
              pace,
              expressiveness,
              format: 'base64',
            }),
          });

          const clientRoundtripMs = Math.round(performance.now() - reqStartedAt);
          const payload = await response.json();

          if (!response.ok) {
            setJobs((prev) =>
              prev.map((item) =>
                item.jobId === job.jobId
                  ? {
                      ...item,
                      status: 'error',
                      clientRoundtripMs,
                      errorMessage: payload?.error || `Erro HTTP ${response.status}`,
                    }
                  : item
              )
            );
            continue;
          }

          const blobUrl = payload.audioBase64
            ? base64ToBlobUrl(payload.audioBase64, 'audio/wav')
            : undefined;
          const serverLatencyMs =
            typeof payload.latencyMs === 'number' ? payload.latencyMs : clientRoundtripMs;
          const durationSeconds = Number(payload.durationSeconds ?? 0);
          const msPer100Chars =
            job.charCount > 0 ? Math.round((serverLatencyMs / job.charCount) * 100) : 0;
          const charsPerSecond =
            durationSeconds > 0 ? Number((job.charCount / durationSeconds).toFixed(1)) : 0;
          const realtimeFactor =
            durationSeconds > 0
              ? Number((serverLatencyMs / 1000 / durationSeconds).toFixed(2))
              : 0;

          const clip: AudioClipItem = {
            id: payload.id,
            mode: 'single',
            text: job.text,
            scenarioLabel: `Benchmark · ${job.title}`,
            voiceId: payload.voice,
            voiceName: selectedVoice.name,
            quality: payload.quality,
            pace,
            expressiveness,
            charCount: job.charCount,
            sampleRate: payload.sampleRate,
            durationSeconds,
            byteSize: payload.byteSize,
            latencyMs: serverLatencyMs,
            createdAt: payload.createdAt,
            audioUrl: payload.audioUrl,
            blobUrl,
            waveform: payload.waveform ?? [],
          };

          clipsByJobIdRef.current.set(job.jobId, clip);
          onRegisterClip(clip);

          setJobs((prev) =>
            prev.map((item) =>
              item.jobId === job.jobId
                ? {
                    ...item,
                    status: 'completed',
                    clipId: payload.id,
                    durationSeconds,
                    byteSize: payload.byteSize,
                    latencyMs: serverLatencyMs,
                    clientRoundtripMs,
                    msPer100Chars,
                    charsPerSecond,
                    realtimeFactor,
                    audioUrl: payload.audioUrl,
                    blobUrl,
                    createdAt: payload.createdAt,
                  }
                : item
            )
          );
        } catch (err) {
          const isAbort = err instanceof Error && err.name === 'AbortError';
          if (isAbort || cancelRequestedRef.current) {
            const remainingIds = new Set(queueToRun.slice(idx).map((j) => j.jobId));
            setJobs((prev) =>
              prev.map((item) =>
                remainingIds.has(item.jobId) &&
                (item.status === 'running' || item.status === 'pending')
                  ? { ...item, status: 'cancelled' }
                  : item
              )
            );
            break;
          }

          setJobs((prev) =>
            prev.map((item) =>
              item.jobId === job.jobId
                ? {
                    ...item,
                    status: 'error',
                    errorMessage: 'Falha de rede ao comunicar com a API local.',
                  }
                : item
            )
          );
        }
      }
    } finally {
      window.clearInterval(timer);
      setWallClockMs(Date.now() - runStartedAt);
      abortRef.current = null;
      setIsRunning(false);
    }
  };

  const handleStartBenchmark = async () => {
    if (plannedQueue.length === 0) {
      setRunError('Selecione ao menos um cenário de texto jurídico antes de iniciar o benchmark.');
      return;
    }
    await executeJobList(plannedQueue, false);
  };

  const handleRetryFailed = async () => {
    const failedList = jobs.filter((j) => j.status === 'error' || j.status === 'cancelled');
    if (failedList.length === 0) return;
    await executeJobList(failedList, true);
  };

  const handleExportReport = (kind: 'json' | 'csv') => {
    if (jobs.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const runOptions: BenchmarkRunOptions = {
      voiceId: selectedVoice.id,
      voiceName: selectedVoice.name,
      qualityStrategy,
      repetitions,
      pace,
      expressiveness,
    };

    if (kind === 'json') {
      const content = buildBenchmarkJsonReport(runOptions, jobs, wallClockMs);
      triggerDownload(
        content,
        `voxcpm2-benchmark-juridico-${stamp}.json`,
        'application/json;charset=utf-8'
      );
    } else {
      const content = buildBenchmarkCsvReport(jobs);
      triggerDownload(
        content,
        `voxcpm2-benchmark-juridico-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
    }
    setExportedKind(kind);
    window.setTimeout(() => setExportedKind(null), 2200);
  };

  const customPreviewChars = customText.trim().length;
  const customPreviewBucket = customPreviewChars > 0 ? classifyTextSize(customPreviewChars) : null;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 flex-1 min-w-[260px] max-w-2xl">
          <h2 className="text-lg font-semibold text-slate-900">
            Benchmark Automatizado em Lote
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Execute automaticamente uma bateria sequencial de textos jurídicos curtos, médios, longos e extensos contra <span className="font-mono text-slate-700">POST /api/v1/audio/speech</span> para medir latência, custo por 100 caracteres e fator tempo real (RTF). Todos os áudios concluídos também são registrados no Histórico.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isRunning ? (
            <button
              type="button"
              onClick={handleStopBenchmark}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Parar Execução</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartBenchmark}
              disabled={plannedQueue.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>
                Iniciar Benchmark ({plannedQueue.length}{' '}
                {plannedQueue.length === 1 ? 'teste' : 'testes'})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Validation / Run Error */}
      {runError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="flex-1">{runError}</p>
          <button
            type="button"
            onClick={() => setRunError(null)}
            className="font-medium underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Live Execution Progress Strip */}
      {jobs.length > 0 && (
        <section
          aria-label="Progresso do benchmark em lote"
          className="border border-slate-200 bg-white rounded-xl p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {isRunning ? (
                <Loader2 className="w-4 h-4 text-blue-700 animate-spin shrink-0" aria-hidden="true" />
              ) : summary.failedJobs > 0 ? (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              )}
              <p className="text-sm font-semibold text-slate-900 truncate">
                {isRunning && currentRunningJob
                  ? `Executando ${processedCount + 1} de ${jobs.length}: ${currentRunningJob.title}`
                  : summary.cancelledJobs > 0
                    ? `Benchmark interrompido · ${summary.completedJobs} concluídos de ${jobs.length}`
                    : `Benchmark finalizado · ${summary.completedJobs} de ${jobs.length} testes concluídos`}
              </p>
            </div>

            <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-500">
              <span>Tempo total: {(wallClockMs / 1000).toFixed(1).replace('.', ',')}s</span>
              <span aria-hidden="true">·</span>
              <span>{progressPct}%</span>
            </div>
          </div>

          <div
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progresso da bateria de testes"
            className="h-2 w-full bg-slate-100 rounded-full overflow-hidden"
          >
            <div
              className={`h-full transition-all duration-300 ${
                isRunning
                  ? 'bg-blue-700'
                  : summary.completedJobs === 0 && summary.failedJobs > 0
                    ? 'bg-red-600'
                    : summary.failedJobs > 0 || summary.cancelledJobs > 0
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>{summary.insight}</span>
            <div className="flex items-center gap-3 shrink-0">
              {!isRunning && summary.failedJobs + summary.cancelledJobs > 0 && (
                <button
                  type="button"
                  onClick={handleRetryFailed}
                  className="text-slate-800 hover:text-blue-700 font-medium whitespace-nowrap cursor-pointer underline underline-offset-2"
                >
                  Reexecutar falhas ({summary.failedJobs + summary.cancelledJobs})
                </button>
              )}
              {!isRunning && summary.completedJobs > 0 && (
                <button
                  type="button"
                  onClick={onGoToHistory}
                  className="text-blue-700 hover:text-blue-800 font-medium whitespace-nowrap cursor-pointer"
                >
                  Ver no Histórico Completo
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Results Summary & Comparative Visual Breakdown */}
      {jobs.length > 0 && (
        <section
          aria-label="Resultados e comparativo de eficiência do benchmark"
          className="border border-slate-200 bg-white rounded-xl overflow-hidden"
        >
          {/* Results Header + Export Controls */}
          <div className="px-5 py-3.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Resultados da Bateria
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                {summary.completedJobs} concluídos · {summary.failedJobs} erros · voz {selectedVoice.name}
              </p>
            </div>

            {!isRunning && (
              <div className="flex flex-wrap items-center gap-2 max-w-full">
                <button
                  type="button"
                  onClick={() => handleExportReport('json')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {exportedKind === 'json' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      <span>JSON exportado</span>
                    </>
                  ) : (
                    <>
                      <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Exportar JSON</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleExportReport('csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {exportedKind === 'csv' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      <span>CSV exportado</span>
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Exportar CSV</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">Latência média da API</p>
              <p className="text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {summary.completedJobs > 0
                  ? `${summary.avgLatencyMs.toLocaleString('pt-BR')} ms`
                  : '—'}
              </p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {summary.completedJobs > 0
                  ? `${summary.minLatencyMs.toLocaleString('pt-BR')}–${summary.maxLatencyMs.toLocaleString('pt-BR')} ms · P95 ${summary.p95LatencyMs.toLocaleString('pt-BR')} ms`
                  : isRunning
                    ? 'Aguardando primeira resposta'
                    : 'Sem amostras válidas'}
              </p>
            </div>

            <div className="p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">Eficiência por volume</p>
              <p className="text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {summary.completedJobs > 0 ? (
                  <>
                    {summary.avgMsPer100Chars.toLocaleString('pt-BR')}{' '}
                    <span className="text-sm font-medium text-slate-500">ms / 100c</span>
                  </>
                ) : (
                  '—'
                )}
              </p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {summary.completedJobs > 0
                  ? `Vazão: ${summary.throughputCharsPerSec.toLocaleString('pt-BR')} chars/s`
                  : 'Custo temporal normalizado'}
              </p>
            </div>

            <div className="p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">Fator Tempo Real (RTF)</p>
              <p className="text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {summary.completedJobs > 0
                  ? `${summary.avgRealtimeFactor.toFixed(2).replace('.', ',')}x`
                  : '—'}
              </p>
              <p className="text-xs text-slate-500">
                {summary.completedJobs === 0
                  ? 'Latência dividida pela duração'
                  : summary.avgRealtimeFactor < 1
                    ? 'Abaixo de 1,0x (mais rápido que tempo real)'
                    : 'Acima de 1,0x (ideal para pré-geração)'}
              </p>
            </div>

            <div className="p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">Volume sintetizado</p>
              <p className="text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {summary.completedJobs > 0
                  ? formatLongDuration(summary.totalDurationSeconds)
                  : '—'}
              </p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {summary.completedJobs > 0
                  ? `${summary.totalChars.toLocaleString('pt-BR')} chars · ${formatByteSize(summary.totalBytes)}`
                  : isRunning
                    ? `${jobs.length} requisições na fila`
                    : `${summary.failedJobs} ${summary.failedJobs === 1 ? 'falha registrada' : 'falhas registradas'}`}
              </p>
            </div>
          </div>

          {/* Visual Comparative Bars by Text Size Tier */}
          {activeTiers.length > 0 && (
            <div className="border-t border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Comparativo por Tamanho de Texto Jurídico
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Escala de latência média (ms), eficiência normalizada (ms/100c) e RTF em cada faixa testada.
                  </p>
                </div>
                {summary.byQuality.length === 2 && (
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-slate-600">
                    {summary.byQuality.map((q) => (
                      <span key={q.quality}>
                        <strong className="font-sans font-semibold text-slate-800">
                          {q.quality === 'studio' ? 'Estúdio' : 'Rápida'}:
                        </strong>{' '}
                        {q.avgLatencyMs.toLocaleString('pt-BR')} ms ({q.avgMsPer100Chars} ms/100c)
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                {activeTiers.map((tier) => {
                  const widthPct = Math.max(8, Math.round((tier.avgLatencyMs / maxTierLatency) * 100));
                  return (
                    <div key={tier.bucket} className="space-y-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900">{tier.label}</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-slate-500">{tier.rangeLabel}</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">
                            média {tier.avgChars.toLocaleString('pt-BR')} chars ({tier.completedCount}{' '}
                            {tier.completedCount === 1 ? 'teste' : 'testes'})
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-slate-700">
                          <span className="font-semibold text-slate-900">
                            {tier.avgLatencyMs.toLocaleString('pt-BR')} ms
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span>{tier.avgMsPer100Chars} ms/100c</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span>RTF {tier.avgRealtimeFactor.toFixed(2).replace('.', ',')}x</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span>{formatDuration(tier.avgDurationSeconds)} áudio</span>
                        </div>
                      </div>

                      <div className="h-2.5 w-full bg-slate-100 rounded-md overflow-hidden">
                        <div
                          className="h-full bg-blue-700 rounded-md transition-all duration-300"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Per-Request Detailed Results Table */}
          <div className="border-t border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Cenário & Faixa</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Chars</th>
                  <th className="py-2.5 px-3 text-right">Duração</th>
                  <th className="py-2.5 px-3 text-right">Latência API</th>
                  <th className="py-2.5 px-3 text-right">ms / 100c</th>
                  <th className="py-2.5 px-3 text-right">RTF</th>
                  <th className="py-2.5 px-5 text-right">Áudio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {jobs.map((job) => {
                  const isPlaying = playingJobId === job.jobId;
                  const clip = clipsByJobIdRef.current.get(job.jobId);
                  return (
                    <tr
                      key={job.jobId}
                      className={`transition-colors ${
                        job.status === 'running' ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3 px-5 max-w-xs">
                        <p className="font-medium text-slate-900 truncate">{job.title}</p>
                        <p className="text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                          <span>{getBucketLabel(job.sizeBucket)}</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span>{job.quality === 'studio' ? 'Estúdio' : 'Rápida'}</span>
                          {repetitions > 1 && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono">Execução #{job.repetition}</span>
                            </>
                          )}
                        </p>
                        {job.errorMessage && (
                          <p className="text-red-700 mt-1">{job.errorMessage}</p>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {job.status === 'completed' && (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Concluído</span>
                          </span>
                        )}
                        {job.status === 'running' && (
                          <span className="inline-flex items-center gap-1.5 text-blue-700 font-medium">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            <span>Sintetizando</span>
                          </span>
                        )}
                        {job.status === 'pending' && (
                          <span className="inline-flex items-center gap-1.5 text-slate-500">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Na fila</span>
                          </span>
                        )}
                        {job.status === 'error' && (
                          <span className="inline-flex items-center gap-1.5 text-red-700 font-medium">
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Erro</span>
                          </span>
                        )}
                        {job.status === 'cancelled' && (
                          <span className="inline-flex items-center gap-1.5 text-slate-500">
                            <Square className="w-3 h-3" aria-hidden="true" />
                            <span>Cancelado</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {job.charCount.toLocaleString('pt-BR')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {typeof job.durationSeconds === 'number'
                          ? formatDuration(job.durationSeconds)
                          : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {typeof job.latencyMs === 'number'
                          ? `${job.latencyMs.toLocaleString('pt-BR')} ms`
                          : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {typeof job.msPer100Chars === 'number'
                          ? `${job.msPer100Chars.toLocaleString('pt-BR')} ms`
                          : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {typeof job.realtimeFactor === 'number'
                          ? `${job.realtimeFactor.toFixed(2).replace('.', ',')}x`
                          : '—'}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        {job.status === 'completed' && (job.blobUrl || job.audioUrl) ? (
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleTogglePlayJob(job)}
                              aria-label={`${isPlaying ? 'Pausar' : 'Ouvir'} áudio de ${job.title}`}
                              className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                            >
                              {isPlaying ? (
                                <Pause className="w-4 h-4" />
                              ) : (
                                <Play className="w-4 h-4" />
                              )}
                            </button>
                            {clip && (
                              <button
                                type="button"
                                onClick={() => onOpenClipInStudio(clip)}
                                aria-label={`Abrir ${job.title} no Estúdio`}
                                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            )}
                            <a
                              href={job.blobUrl || job.audioUrl}
                              download={`voxcpm2-bench-${job.caseId}-${job.quality}.wav`}
                              aria-label={`Baixar WAV de ${job.title}`}
                              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              <Download className="w-4 h-4" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Configuration Grid: Scenario Matrix (left) + Run Parameters (right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Legal Scenario Suite Selector */}
        <section
          aria-label="Cenários de texto jurídico para benchmark"
          className="xl:col-span-8 border border-slate-200 bg-white rounded-xl overflow-hidden"
        >
          <div className="p-5 border-b border-slate-200 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex-1 min-w-[220px]">
                <h3 className="text-sm font-semibold text-slate-900">
                  Bateria de Cenários Jurídicos ({selectedIds.length} de {cases.length} selecionados)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Escolha um conjunto predefinido ou marque manualmente os textos curtos, médios e discursos longos.
                </p>
              </div>

              <button
                type="button"
                disabled={isRunning}
                onClick={() => {
                  setShowCustomForm((v) => !v);
                  setCustomFormError(null);
                }}
                aria-expanded={showCustomForm}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showCustomForm ? 'Fechar formulário' : 'Adicionar texto'}</span>
              </button>
            </div>

            {/* Preset Filter Buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'tres-faixas', label: '3 Faixas (Curto + Médio + Longo)' },
                  { id: 'padrao-quatro', label: '4 Faixas (Até Discurso Extenso)' },
                  { id: 'discursos-juridicos', label: 'Discursos Jurídicos' },
                  { id: 'suite-completa', label: `Suite Completa (${cases.length})` },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isRunning}
                  onClick={() => handleApplyPreset(preset.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                    activePreset === preset.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 hover:text-slate-900 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Inline Custom Legal Script Form */}
          {showCustomForm && (
            <form
              onSubmit={handleAddCustomCase}
              className="p-5 bg-slate-50/80 border-b border-slate-200 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900">
                  Novo cenário de teste personalizado
                </p>
                {customPreviewBucket && (
                  <span className="text-xs font-mono tabular-nums text-blue-700">
                    Faixa automática: {getBucketLabel(customPreviewBucket)} ·{' '}
                    {customPreviewChars.toLocaleString('pt-BR')} chars
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="custom-bench-title" className="sr-only">
                  Título do cenário personalizado
                </label>
                <input
                  id="custom-bench-title"
                  type="text"
                  maxLength={90}
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Ex.: Discurso Jurídico · Defesa Trabalhista"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                />

                <label htmlFor="custom-bench-text" className="sr-only">
                  Texto jurídico para incluir no benchmark
                </label>
                <textarea
                  id="custom-bench-text"
                  rows={4}
                  value={customText}
                  onChange={(e) => {
                    setCustomText(e.target.value);
                    if (customFormError) setCustomFormError(null);
                  }}
                  placeholder="Cole aqui o roteiro ou discurso jurídico que deseja medir no lote automatizado..."
                  className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              {customFormError && (
                <p role="alert" className="text-xs text-red-700">
                  {customFormError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCustomForm(false);
                    setCustomFormError(null);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Incluir no lote
                </button>
              </div>
            </form>
          )}

          {/* Scenario Checklist */}
          <div className="divide-y divide-slate-100">
            {cases.map((item) => {
              const checked = selectedIds.includes(item.id);
              const isExpanded = expandedCaseId === item.id;
              const charLen = item.text.trim().length;
              const wordsLen = countWords(item.text);

              return (
                <div
                  key={item.id}
                  className={`px-5 py-3.5 transition-colors ${
                    checked ? 'bg-white' : 'bg-slate-50/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <label className="flex items-start gap-3 flex-1 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isRunning}
                        onChange={() => handleToggleCase(item.id)}
                        className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 leading-snug">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                          <span className="font-medium text-slate-700">
                            {getBucketLabel(item.sizeBucket)}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono tabular-nums">
                            {charLen.toLocaleString('pt-BR')} chars
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono tabular-nums">{wordsLen} palavras</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span>{item.category}</span>
                        </p>
                      </div>
                    </label>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedCaseId(isExpanded ? null : item.id)}
                        aria-expanded={isExpanded}
                        aria-label={`${isExpanded ? 'Ocultar' : 'Visualizar'} texto de ${item.title}`}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <span>{isExpanded ? 'Ocultar' : 'Texto'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>

                      {item.isCustom && (
                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() => handleRemoveCustomCase(item.id)}
                          aria-label={`Remover cenário personalizado ${item.title}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <p className="mt-3 ml-7 text-xs leading-relaxed text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg p-3 whitespace-pre-line">
                      {item.text}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Execution Parameters Rail */}
        <aside className="xl:col-span-4 border border-slate-200 bg-white rounded-xl p-5 space-y-5">
          <div className="pb-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Parâmetros da Bateria</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Defina voz, perfil de síntese e repetições para o lote automatizado
            </p>
          </div>

          {/* Voice Selector */}
          <div className="space-y-1.5">
            <label htmlFor="bench-voice-select" className="block text-xs font-medium text-slate-700">
              Voz utilizada no teste
            </label>
            <select
              id="bench-voice-select"
              value={selectedVoice.id}
              disabled={isRunning}
              onChange={(e) => onSelectVoiceId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none disabled:opacity-60"
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} {v.featured ? '(Padrão)' : `· ${v.gender}`}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500">{selectedVoice.subtitle}</p>
          </div>

          {/* Quality Strategy */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">Perfil de síntese</span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'studio', label: 'Estúdio' },
                  { id: 'standard', label: 'Rápida' },
                  { id: 'compare', label: 'Comparar' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isRunning}
                  onClick={() => setQualityStrategy(opt.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                    qualityStrategy === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              {qualityStrategy === 'compare'
                ? 'Executa cada texto em Estúdio e Rápida para comparar latência lado a lado.'
                : qualityStrategy === 'studio'
                  ? 'Mede a voz desenhada com máxima expressividade.'
                  : 'Mede o perfil otimizado para baixa latência e alto volume.'}
            </p>
          </div>

          {/* Repetitions */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">
              Repetições por cenário
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              {([1, 2, 3] as const).map((rep) => (
                <button
                  key={rep}
                  type="button"
                  disabled={isRunning}
                  onClick={() => setRepetitions(rep)}
                  className={`py-1.5 px-2 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                    repetitions === rep
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {rep}x
                </button>
              ))}
            </div>
          </div>

          {/* Pace */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">Ritmo da fala</span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'calmo', label: 'Calmo' },
                  { id: 'natural', label: 'Natural' },
                  { id: 'dinamico', label: 'Dinâmico' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={isRunning}
                  onClick={() => setPace(item.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                    pace === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Expressiveness */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">Expressividade</span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'suave', label: 'Suave' },
                  { id: 'equilibrada', label: 'Equilibrada' },
                  { id: 'expressiva', label: 'Expressiva' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={isRunning}
                  onClick={() => setExpressiveness(item.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                    expressiveness === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Inter-request Pacing */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">
              Intervalo entre requisições
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              {(
                [
                  { ms: 0, label: 'Sem pausa' },
                  { ms: 1500, label: '1,5s' },
                  { ms: 3000, label: '3,0s' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.ms}
                  type="button"
                  disabled={isRunning}
                  onClick={() => setDelayMs(opt.ms)}
                  className={`py-1.5 px-2 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                    delayMs === opt.ms
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Ajuda a evitar limites temporários (429) em baterias longas.
            </p>
          </div>

          {/* Execution Plan Summary */}
          <div className="pt-4 border-t border-slate-100 space-y-2 text-xs">
            <div className="flex items-center justify-between text-slate-600">
              <span>Requisições planejadas</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {plannedQueue.length}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Total de caracteres</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {plannedTotalChars.toLocaleString('pt-BR')}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Execução</span>
              <span className="font-mono text-slate-700">
                Sequencial ({delayMs === 0 ? 'sem pausa' : `${(delayMs / 1000).toFixed(1).replace('.', ',')}s`})
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
