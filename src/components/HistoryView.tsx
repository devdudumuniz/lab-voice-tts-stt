import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileJson,
  FileSpreadsheet,
  Play,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { formatByteSize, formatDuration } from '../lib/audioUtils';
import {
  buildHistoryCsvExport,
  buildHistoryJsonExport,
  computeClipEfficiency,
  computeHistoryStats,
  formatLongDuration,
  getBucketLabel,
  TEXT_SIZE_BUCKETS,
  type TextSizeBucket,
} from '../lib/historyAnalytics';
import type { AudioClipItem } from '../types/studio';

interface HistoryViewProps {
  clips: AudioClipItem[];
  activeClipId: string | null;
  onPlayClip: (clip: AudioClipItem) => void;
  onReuseInStudio: (clip: AudioClipItem) => void;
  onDeleteClip: (id: string) => void;
  onClearAll: () => void;
  onGoToStudio: () => void;
  onGoToBenchmark: () => void;
}

type BucketFilter = 'all' | TextSizeBucket;
type QualityFilter = 'all' | 'studio' | 'standard';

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

export function HistoryView({
  clips,
  activeClipId,
  onPlayClip,
  onReuseInStudio,
  onDeleteClip,
  onClearAll,
  onGoToStudio,
  onGoToBenchmark,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [bucketFilter, setBucketFilter] = useState<BucketFilter>('all');
  const [qualityFilter, setQualityFilter] = useState<QualityFilter>('all');
  const [exportedKind, setExportedKind] = useState<'json' | 'csv' | null>(null);

  const overallStats = useMemo(() => computeHistoryStats(clips), [clips]);

  const filteredClips = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clips.filter((clip) => {
      const eff = computeClipEfficiency(clip);
      if (bucketFilter !== 'all' && eff.sizeBucket !== bucketFilter) return false;
      if (qualityFilter !== 'all' && clip.quality !== qualityFilter) return false;
      if (!q) return true;
      return (
        clip.text.toLowerCase().includes(q) ||
        clip.voiceName.toLowerCase().includes(q) ||
        clip.voiceId.toLowerCase().includes(q) ||
        (clip.scenarioLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [clips, search, bucketFilter, qualityFilter]);

  const handleExport = (kind: 'json' | 'csv') => {
    if (clips.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    if (kind === 'json') {
      const content = buildHistoryJsonExport(clips);
      triggerDownload(content, `voxcpm2-historico-${stamp}.json`, 'application/json;charset=utf-8');
    } else {
      const content = buildHistoryCsvExport(clips);
      triggerDownload(content, `voxcpm2-historico-${stamp}.csv`, 'text/csv;charset=utf-8');
    }
    setExportedKind(kind);
    window.setTimeout(() => setExportedKind(null), 2200);
  };

  if (clips.length === 0) {
    return (
      <div className="space-y-6">
        <div className="border border-slate-200 bg-white rounded-xl p-12 text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Laboratório de Eficiência sem registros ainda
          </h2>
          <p className="text-sm text-slate-500 max-w-lg mx-auto">
            Gere áudios de diferentes tamanhos no Estúdio (Curto, Médio, Longo ou Extenso) para acompanhar tempo total de áudio, consumo de caracteres, latência média e exportar os resultados em JSON ou CSV.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onGoToBenchmark}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Executar Benchmark em Lote
            </button>
            <button
              type="button"
              onClick={onGoToStudio}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Abrir Estúdio
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Histórico & Laboratório de Eficiência
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {clips.length} {clips.length === 1 ? 'teste registrado' : 'testes registrados'} ·{' '}
            {overallStats.studioCount} Estúdio · {overallStats.standardCount} Rápida
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full">
          <button
            type="button"
            onClick={() => handleExport('json')}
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
            onClick={() => handleExport('csv')}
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

          <button
            type="button"
            onClick={onClearAll}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 border border-slate-200 bg-white hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Limpar histórico
          </button>
        </div>
      </div>

      {/* Detailed Statistics Panel (Single-Elevation 4-Column Strip) */}
      <section
        aria-label="Estatísticas detalhadas de geração de áudio"
        className="border border-slate-200 bg-white rounded-xl overflow-hidden"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500">Tempo total de áudio gerado</p>
            <p className="text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
              {formatLongDuration(overallStats.totalDurationSeconds)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              Média {formatLongDuration(overallStats.avgDurationSeconds)} ·{' '}
              {formatByteSize(overallStats.totalBytes)}
            </p>
          </div>

          <div className="p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500">Consumo total de caracteres</p>
            <p className="text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
              {overallStats.totalChars.toLocaleString('pt-BR')}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              Média {overallStats.avgChars.toLocaleString('pt-BR')} chars ·{' '}
              {overallStats.totalWords.toLocaleString('pt-BR')} palavras
            </p>
          </div>

          <div className="p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500">Latência média das requisições</p>
            <p className="text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
              {overallStats.avgLatencyMs.toLocaleString('pt-BR')} ms
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {overallStats.minLatencyMs.toLocaleString('pt-BR')}–{overallStats.maxLatencyMs.toLocaleString('pt-BR')} ms · P95 {overallStats.p95LatencyMs.toLocaleString('pt-BR')} ms
            </p>
          </div>

          <div className="p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500">Eficiência de síntese</p>
            <p className="text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
              {overallStats.avgMsPer100Chars.toLocaleString('pt-BR')}{' '}
              <span className="text-sm font-medium text-slate-500">ms / 100c</span>
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              Fator tempo real (RTF): {overallStats.avgRealtimeFactor.toFixed(2).replace('.', ',')}x
            </p>
          </div>
        </div>

        {/* Efficiency Breakdown by Text Size Scenario */}
        <div className="border-t border-slate-200">
          <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">
                Desempenho por Faixa de Tamanho de Texto
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Compare latência e eficiência entre textos curtos, médios, longos e extensos. Clique em uma faixa para filtrar os registros abaixo.
              </p>
            </div>
            {bucketFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setBucketFilter('all')}
                className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
              >
                Mostrar todas as faixas
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Cenário de tamanho</th>
                  <th className="py-2.5 px-4 text-right">Testes</th>
                  <th className="py-2.5 px-4 text-right">Caracteres</th>
                  <th className="py-2.5 px-4 text-right">Áudio total</th>
                  <th className="py-2.5 px-4 text-right">Latência média</th>
                  <th className="py-2.5 px-4 text-right">ms / 100 chars</th>
                  <th className="py-2.5 px-5 text-right">RTF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {overallStats.bySizeBucket.map((row) => {
                  const meta = TEXT_SIZE_BUCKETS.find((b) => b.id === row.bucket)!;
                  const isActive = bucketFilter === row.bucket;
                  return (
                    <tr
                      key={row.bucket}
                      className={`transition-colors ${
                        isActive ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-2.5 px-5">
                        <button
                          type="button"
                          onClick={() =>
                            setBucketFilter((curr) => (curr === row.bucket ? 'all' : row.bucket))
                          }
                          className="text-left cursor-pointer group"
                        >
                          <span
                            className={`font-medium ${
                              isActive ? 'text-blue-700' : 'text-slate-900 group-hover:text-blue-700'
                            }`}
                          >
                            {row.label}
                          </span>
                          <span className="text-slate-400 mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-slate-500">{row.rangeLabel}</span>
                          <span className="hidden md:inline text-slate-400 ml-2">({meta.hint})</span>
                        </button>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.count}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.totalChars > 0 ? row.totalChars.toLocaleString('pt-BR') : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.count > 0 ? formatLongDuration(row.totalDurationSeconds) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.count > 0 ? `${row.avgLatencyMs.toLocaleString('pt-BR')} ms` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.count > 0 ? `${row.avgMsPer100Chars.toLocaleString('pt-BR')} ms` : '—'}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono tabular-nums text-slate-700">
                        {row.count > 0 ? `${row.avgRealtimeFactor.toFixed(2).replace('.', ',')}x` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Filter Bar for Records Table */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white rounded-xl p-3.5">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="history-search-input" className="sr-only">
            Filtrar histórico por texto, voz ou cenário
          </label>
          <input
            id="history-search-input"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por texto, voz ou cenário..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 max-w-full overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'curto', label: 'Curto' },
                { id: 'medio', label: 'Médio' },
                { id: 'longo', label: 'Longo' },
                { id: 'extenso', label: 'Extenso' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBucketFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  bucketFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(
              [
                { id: 'all', label: 'Todos perfis' },
                { id: 'studio', label: 'Estúdio' },
                { id: 'standard', label: 'Rápida' },
              ] as const
            ).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setQualityFilter(q.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  qualityFilter === q.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Records Data Table */}
      <div className="border border-slate-200 bg-white rounded-xl overflow-hidden">
        {filteredClips.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900">
              Nenhum registro corresponde aos filtros selecionados
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setBucketFilter('all');
                setQualityFilter('all');
              }}
              className="px-3 py-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 border border-slate-200 rounded-lg cursor-pointer"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Voz, Cenário & Roteiro</th>
                  <th className="py-2.5 px-4 text-right">Chars</th>
                  <th className="py-2.5 px-4 text-right">Duração</th>
                  <th className="py-2.5 px-4 text-right">Latência</th>
                  <th className="py-2.5 px-4 text-right">Eficiência</th>
                  <th className="py-2.5 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredClips.map((clip) => {
                  const isSelected = clip.id === activeClipId;
                  const downloadUrl = clip.blobUrl || clip.audioUrl;
                  const eff = computeClipEfficiency(clip);
                  return (
                    <tr
                      key={clip.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3.5 px-5 max-w-md">
                        <p className="font-medium text-slate-900 flex flex-wrap items-center gap-x-1.5">
                          <span>{clip.voiceName}</span>
                          {clip.scenarioLabel && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-blue-700 font-medium">{clip.scenarioLabel}</span>
                            </>
                          )}
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-normal text-slate-500">
                            {getBucketLabel(eff.sizeBucket)}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-normal text-slate-500">
                            {clip.quality === 'studio' ? 'Estúdio' : 'Rápida'}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-normal text-slate-500 font-mono tabular-nums">
                            {new Date(clip.createdAt).toLocaleTimeString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </p>
                        <p className="text-slate-600 truncate mt-0.5">{clip.text}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {eff.charCount.toLocaleString('pt-BR')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatDuration(clip.durationSeconds)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {clip.latencyMs.toLocaleString('pt-BR')} ms
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {eff.msPer100Chars} ms/100c · {eff.realtimeFactor.toFixed(2).replace('.', ',')}x
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPlayClip(clip)}
                            aria-label={`Ouvir áudio de ${clip.voiceName}`}
                            className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Play className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onReuseInStudio(clip)}
                            aria-label={`Reabrir roteiro de ${clip.voiceName} no estúdio`}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                          <a
                            href={downloadUrl}
                            download={`voxcpm2-${clip.voiceId}-${clip.id.slice(0, 8)}.wav`}
                            aria-label={`Baixar WAV de ${clip.voiceName}`}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => onDeleteClip(clip.id)}
                            aria-label={`Remover gravação ${clip.id.slice(0, 8)}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
