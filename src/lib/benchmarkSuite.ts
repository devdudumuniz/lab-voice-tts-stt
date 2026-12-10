import {
  classifyTextSize,
  countWords,
  escapeCsvCell,
  TEXT_SIZE_BUCKETS,
  type TextSizeBucket,
} from './historyAnalytics.ts';
import type { ExpressivenessPreset, PacePreset, QualityMode } from './ttsConfig.ts';

export type BenchmarkQualityStrategy = 'studio' | 'standard' | 'compare';

export type BenchmarkJobStatus = 'pending' | 'running' | 'completed' | 'error' | 'cancelled';

export interface BenchmarkTestCase {
  id: string;
  title: string;
  category: 'Atendimento ao Cliente' | 'Andamento Processual' | 'Discurso Jurídico' | 'Personalizado';
  sizeBucket: TextSizeBucket;
  text: string;
  defaultSelected: boolean;
  isCustom?: boolean;
}

export interface BenchmarkRunOptions {
  voiceId: string;
  voiceName: string;
  qualityStrategy: BenchmarkQualityStrategy;
  repetitions: 1 | 2 | 3;
  pace: PacePreset;
  expressiveness: ExpressivenessPreset;
}

export interface BenchmarkJob {
  jobId: string;
  caseId: string;
  title: string;
  category: BenchmarkTestCase['category'];
  sizeBucket: TextSizeBucket;
  text: string;
  charCount: number;
  wordCount: number;
  quality: QualityMode;
  repetition: number;
  status: BenchmarkJobStatus;
  errorMessage?: string;
  clipId?: string;
  durationSeconds?: number;
  byteSize?: number;
  latencyMs?: number;
  clientRoundtripMs?: number;
  msPer100Chars?: number;
  charsPerSecond?: number;
  realtimeFactor?: number;
  audioUrl?: string;
  blobUrl?: string;
  createdAt?: string;
}

export interface BenchmarkTierBreakdown {
  bucket: TextSizeBucket;
  label: string;
  rangeLabel: string;
  completedCount: number;
  failedCount: number;
  avgChars: number;
  avgDurationSeconds: number;
  avgLatencyMs: number;
  minLatencyMs: number;
  maxLatencyMs: number;
  avgMsPer100Chars: number;
  avgRealtimeFactor: number;
}

export interface BenchmarkQualityBreakdown {
  quality: QualityMode;
  label: string;
  completedCount: number;
  avgLatencyMs: number;
  avgMsPer100Chars: number;
  avgRealtimeFactor: number;
  totalDurationSeconds: number;
}

export interface BenchmarkSummary {
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  pendingJobs: number;
  totalChars: number;
  totalWords: number;
  totalDurationSeconds: number;
  totalBytes: number;
  totalLatencyMs: number;
  avgLatencyMs: number;
  minLatencyMs: number;
  maxLatencyMs: number;
  p95LatencyMs: number;
  avgMsPer100Chars: number;
  avgRealtimeFactor: number;
  throughputCharsPerSec: number;
  byTier: BenchmarkTierBreakdown[];
  byQuality: BenchmarkQualityBreakdown[];
  insight: string;
}

export const LEGAL_BENCHMARK_CASES: BenchmarkTestCase[] = [
  {
    id: 'curto-ura-boas-vindas',
    title: 'Boas-vindas URA · Recepção Jurídica',
    category: 'Atendimento ao Cliente',
    sizeBucket: 'curto',
    defaultSelected: true,
    text: 'Olá! Seja muito bem-vindo ao nosso escritório de advocacia. Para falar sobre seu processo, aguarde um instante que já vamos atender você.',
  },
  {
    id: 'curto-confirmacao-protocolo',
    title: 'Confirmação de Protocolo de Petição',
    category: 'Andamento Processual',
    sizeBucket: 'curto',
    defaultSelected: false,
    text: 'Confirmamos o protocolo da sua petição no tribunal hoje. O comprovante já está salvo no seu dossiê e nossa equipe acompanha o prazo.',
  },
  {
    id: 'medio-agendamento-consulta',
    title: 'Confirmação de Consulta e Documentos',
    category: 'Atendimento ao Cliente',
    sizeBucket: 'medio',
    defaultSelected: true,
    text: 'Olá! Passando para confirmar a sua consulta jurídica amanhã, às quinze horas, por videochamada ou presencialmente no escritório. Para agilizar a análise com o advogado responsável, se puder, deixe separados um documento com foto, o contrato e os comprovantes principais do seu caso. Se precisar remarcar, basta responder esta mensagem que ajustamos o horário com todo cuidado.',
  },
  {
    id: 'medio-orientacao-audiencia',
    title: 'Orientação Pré-Audiência de Conciliação',
    category: 'Andamento Processual',
    sizeBucket: 'medio',
    defaultSelected: false,
    text: 'Olá! Nossa equipe jurídica entrou em contato para alinhar os detalhes da sua audiência de conciliação marcada para esta quinta-feira, às dez horas. Recomendamos conectar-se com quinze minutos de antecedência em um local silencioso e com documento oficial em mãos. Fique tranquilo: o advogado que conduz o seu processo estará ao seu lado durante toda a sessão para garantir que qualquer proposta de acordo preserve integralmente os seus direitos.',
  },
  {
    id: 'longo-atualizacao-processual',
    title: 'Relatório Detalhado de Andamento Processual',
    category: 'Andamento Processual',
    sizeBucket: 'longo',
    defaultSelected: false,
    text: 'Olá! Tudo bem com você? Estamos entrando em contato pela equipe de atendimento ao cliente do escritório para compartilhar uma atualização detalhada sobre o andamento do seu processo. Nesta semana, o magistrado analisou a manifestação técnica que protocolamos, acolheu o pedido de juntada de provas complementares e determinou a intimação da parte contrária para apresentar resposta oficial no prazo legal de quinze dias úteis. Esse avanço confirma que a estratégia construída desde a nossa primeira reunião segue firme e bem fundamentada. Neste momento, você não precisa enviar nenhum novo comprovante nem comparecer ao fórum. Continuamos monitorando diariamente o Diário de Justiça e, assim que houver nova movimentação ou designação de audiência de instrução, voltaremos a entrar em contato imediatamente. Caso deseje revisar algum ponto com o advogado responsável, basta responder por aqui para agendarmos uma breve conversa.',
  },
  {
    id: 'longo-sustentacao-oral',
    title: 'Discurso Jurídico · Sustentação Oral em Recurso',
    category: 'Discurso Jurídico',
    sizeBucket: 'longo',
    defaultSelected: true,
    text: 'Excelentíssimos senhores desembargadores, ilustre representante do Ministério Público e estimados colegas presentes nesta sessão de julgamento. Cumprimento a todos com profundo respeito institucional e passo a expor, de forma objetiva, os fundamentos fáticos e jurídicos que impõem a reforma integral da sentença recorrida.\n\nO ponto central desta demanda não envolve mera divergência interpretativa, mas a efetiva preservação da boa-fé objetiva e do equilíbrio contratual consagrados no ordenamento brasileiro. Como demonstram os documentos acostados desde a petição inicial, o recorrente cumpriu rigorosamente todas as obrigações assumidas, mantendo adimplência contínua e comunicação transparente. Ainda assim, foi surpreendido por uma rescisão unilateral desprovida de aviso prévio razoável e acompanhada de cobranças desproporcionais.\n\nA jurisprudência consolidada desta Corte tem reiterado que a autonomia privada não legitima condutas abusivas que frustrem a legítima expectativa do contratante vulnerável. Diante da prova documental inequívoca e da ausência de justificativa técnica pela parte recorrida, requer-se o provimento do presente recurso, restabelecendo-se a justiça e a segurança jurídica no caso concreto. Muito obrigada pela atenção.',
  },
  {
    id: 'extenso-parecer-jornada',
    title: 'Discurso Jurídico Extenso · Parecer e Jornada do Cliente',
    category: 'Discurso Jurídico',
    sizeBucket: 'extenso',
    defaultSelected: true,
    text: 'Excelentíssimos participantes, clientes e parceiros, sejam muito bem-vindos à apresentação institucional do nosso parecer estratégico e da jornada de atendimento jurídico do escritório. Preparamos esta exposição completa para detalhar, com clareza, acolhimento e rigor técnico, como estruturamos a defesa dos interesses confiados à nossa equipe desde a triagem inicial até a conclusão definitiva de cada demanda.\n\nNa primeira fase, realizamos uma auditoria minuciosa da documentação apresentada, mapeando fatos relevantes, prazos prescricionais, riscos processuais e oportunidades de resolução consensual. Todas as informações compartilhadas conosco permanecem protegidas pelo sigilo profissional previsto no Estatuto da Advocacia e pelas diretrizes rigorosas da Lei Geral de Proteção de Dados, assegurando confidencialidade absoluta em cada etapa do relacionamento.\n\nNa segunda fase, elaboramos o parecer jurídico fundamentado na legislação vigente, na doutrina especializada e nos precedentes atualizados dos tribunais superiores. Sempre que identificamos margem para composição amigável segura e vantajosa, conduzimos a negociação extrajudicial com firmeza técnica e transparência, reduzindo custos operacionais e o desgaste emocional do cliente. Quando a via judicial se mostra indispensável, estruturamos petições objetivas, lastreadas em provas consistentes e teses sólidas para sustentar cada pedido perante o juízo competente.\n\nPor fim, destacamos nosso compromisso permanente com a comunicação acessível. Sabemos que a linguagem jurídica excessivamente hermética gera insegurança e distancia o cliente das decisões que impactam diretamente o seu patrimônio, a sua empresa ou a sua família. Por essa razão, cada movimentação relevante nos autos é traduzida em informes periódicos claros, explicando o significado prático da decisão judicial e os cenários previstos para os meses seguintes.\n\nAgradecemos profundamente a confiança depositada em nosso trabalho. Permanecemos à disposição pelos canais oficiais de atendimento para aprofundar qualquer ponto deste parecer e caminhar ao seu lado com ética, diligência e transparência.',
  },
];

export type BenchmarkPresetId = 'tres-faixas' | 'padrao-quatro' | 'discursos-juridicos' | 'suite-completa';

export function getPresetCaseIds(preset: BenchmarkPresetId, allCases: BenchmarkTestCase[]): string[] {
  if (preset === 'suite-completa') {
    return allCases.map((c) => c.id);
  }
  if (preset === 'tres-faixas') {
    return ['curto-ura-boas-vindas', 'medio-agendamento-consulta', 'longo-sustentacao-oral'].filter(
      (id) => allCases.some((c) => c.id === id)
    );
  }
  if (preset === 'discursos-juridicos') {
    return allCases
      .filter((c) => c.category === 'Discurso Jurídico' || c.isCustom)
      .map((c) => c.id);
  }
  // padrao-quatro: 1 curto, 1 médio, 1 longo discurso, 1 extenso discurso
  return allCases.filter((c) => c.defaultSelected || c.isCustom).map((c) => c.id);
}

export function createCustomBenchmarkCase(title: string, text: string): BenchmarkTestCase {
  const cleanText = text.trim();
  const bucket = classifyTextSize(cleanText.length);
  return {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: title.trim() || `Cenário personalizado (${bucket})`,
    category: 'Personalizado',
    sizeBucket: bucket,
    text: cleanText,
    defaultSelected: true,
    isCustom: true,
  };
}

export function expandBenchmarkQueue(
  selectedCases: BenchmarkTestCase[],
  options: Pick<BenchmarkRunOptions, 'qualityStrategy' | 'repetitions'>
): BenchmarkJob[] {
  const qualities: QualityMode[] =
    options.qualityStrategy === 'compare'
      ? ['studio', 'standard']
      : [options.qualityStrategy];

  const jobs: BenchmarkJob[] = [];
  for (const testCase of selectedCases) {
    const trimmed = testCase.text.trim();
    if (!trimmed) continue;
    const charCount = trimmed.length;
    const wordCount = countWords(trimmed);
    const sizeBucket = classifyTextSize(charCount);

    for (const quality of qualities) {
      for (let rep = 1; rep <= options.repetitions; rep++) {
        jobs.push({
          jobId: `${testCase.id}__${quality}__r${rep}`,
          caseId: testCase.id,
          title: testCase.title,
          category: testCase.category,
          sizeBucket,
          text: trimmed,
          charCount,
          wordCount,
          quality,
          repetition: rep,
          status: 'pending',
        });
      }
    }
  }
  return jobs;
}

function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, Math.ceil(sortedAsc.length * p) - 1));
  return sortedAsc[idx];
}

export function computeBenchmarkSummary(jobs: BenchmarkJob[]): BenchmarkSummary {
  const completed = jobs.filter((j) => j.status === 'completed' && typeof j.latencyMs === 'number');
  const failedJobs = jobs.filter((j) => j.status === 'error').length;
  const cancelledJobs = jobs.filter((j) => j.status === 'cancelled').length;
  const pendingJobs = jobs.filter((j) => j.status === 'pending' || j.status === 'running').length;

  const emptyTiers: BenchmarkTierBreakdown[] = TEXT_SIZE_BUCKETS.map((meta) => ({
    bucket: meta.id,
    label: meta.label,
    rangeLabel: meta.rangeLabel,
    completedCount: 0,
    failedCount: jobs.filter((j) => j.sizeBucket === meta.id && j.status === 'error').length,
    avgChars: 0,
    avgDurationSeconds: 0,
    avgLatencyMs: 0,
    minLatencyMs: 0,
    maxLatencyMs: 0,
    avgMsPer100Chars: 0,
    avgRealtimeFactor: 0,
  }));

  if (completed.length === 0) {
    return {
      totalJobs: jobs.length,
      completedJobs: 0,
      failedJobs,
      cancelledJobs,
      pendingJobs,
      totalChars: 0,
      totalWords: 0,
      totalDurationSeconds: 0,
      totalBytes: 0,
      totalLatencyMs: 0,
      avgLatencyMs: 0,
      minLatencyMs: 0,
      maxLatencyMs: 0,
      p95LatencyMs: 0,
      avgMsPer100Chars: 0,
      avgRealtimeFactor: 0,
      throughputCharsPerSec: 0,
      byTier: emptyTiers,
      byQuality: [],
      insight:
        failedJobs > 0
          ? 'Nenhuma requisição concluiu com sucesso. Verifique a conexão com a API e os detalhes de erro abaixo.'
          : 'Selecione os cenários jurídicos e inicie o benchmark para medir latência, custo por 100 caracteres e fator tempo real.',
    };
  }

  let totalChars = 0;
  let totalWords = 0;
  let totalDurationSeconds = 0;
  let totalBytes = 0;
  let totalLatencyMs = 0;
  const latencies: number[] = [];

  for (const job of completed) {
    const latency = Math.max(0, job.latencyMs ?? 0);
    const duration = Math.max(0, job.durationSeconds ?? 0);
    const bytes = Math.max(0, job.byteSize ?? 0);
    totalChars += job.charCount;
    totalWords += job.wordCount;
    totalDurationSeconds += duration;
    totalBytes += bytes;
    totalLatencyMs += latency;
    latencies.push(latency);
  }

  latencies.sort((a, b) => a - b);

  const byTier: BenchmarkTierBreakdown[] = TEXT_SIZE_BUCKETS.map((meta) => {
    const tierCompleted = completed.filter((j) => j.sizeBucket === meta.id);
    const tierFailed = jobs.filter((j) => j.sizeBucket === meta.id && j.status === 'error').length;
    if (tierCompleted.length === 0) {
      return {
        bucket: meta.id,
        label: meta.label,
        rangeLabel: meta.rangeLabel,
        completedCount: 0,
        failedCount: tierFailed,
        avgChars: 0,
        avgDurationSeconds: 0,
        avgLatencyMs: 0,
        minLatencyMs: 0,
        maxLatencyMs: 0,
        avgMsPer100Chars: 0,
        avgRealtimeFactor: 0,
      };
    }

    const tierLatencies = tierCompleted.map((j) => Math.max(0, j.latencyMs ?? 0));
    const sumLatency = tierLatencies.reduce((a, b) => a + b, 0);
    const sumChars = tierCompleted.reduce((a, j) => a + j.charCount, 0);
    const sumDuration = tierCompleted.reduce((a, j) => a + Math.max(0, j.durationSeconds ?? 0), 0);

    return {
      bucket: meta.id,
      label: meta.label,
      rangeLabel: meta.rangeLabel,
      completedCount: tierCompleted.length,
      failedCount: tierFailed,
      avgChars: Math.round(sumChars / tierCompleted.length),
      avgDurationSeconds: Number((sumDuration / tierCompleted.length).toFixed(2)),
      avgLatencyMs: Math.round(sumLatency / tierCompleted.length),
      minLatencyMs: Math.min(...tierLatencies),
      maxLatencyMs: Math.max(...tierLatencies),
      avgMsPer100Chars: sumChars > 0 ? Math.round((sumLatency / sumChars) * 100) : 0,
      avgRealtimeFactor:
        sumDuration > 0 ? Number((sumLatency / 1000 / sumDuration).toFixed(2)) : 0,
    };
  });

  const byQuality: BenchmarkQualityBreakdown[] = (['studio', 'standard'] as const)
    .map((q) => {
      const qJobs = completed.filter((j) => j.quality === q);
      if (qJobs.length === 0) return null;
      const sumLatency = qJobs.reduce((a, j) => a + Math.max(0, j.latencyMs ?? 0), 0);
      const sumChars = qJobs.reduce((a, j) => a + j.charCount, 0);
      const sumDuration = qJobs.reduce((a, j) => a + Math.max(0, j.durationSeconds ?? 0), 0);
      return {
        quality: q,
        label: q === 'studio' ? 'Estúdio (Voz desenhada)' : 'Rápida (Baixa latência)',
        completedCount: qJobs.length,
        avgLatencyMs: Math.round(sumLatency / qJobs.length),
        avgMsPer100Chars: sumChars > 0 ? Math.round((sumLatency / sumChars) * 100) : 0,
        avgRealtimeFactor:
          sumDuration > 0 ? Number((sumLatency / 1000 / sumDuration).toFixed(2)) : 0,
        totalDurationSeconds: Number(sumDuration.toFixed(2)),
      };
    })
    .filter((item): item is BenchmarkQualityBreakdown => item !== null);

  const avgLatencyMs = Math.round(totalLatencyMs / completed.length);
  const avgMsPer100Chars = totalChars > 0 ? Math.round((totalLatencyMs / totalChars) * 100) : 0;
  const avgRealtimeFactor =
    totalDurationSeconds > 0
      ? Number((totalLatencyMs / 1000 / totalDurationSeconds).toFixed(2))
      : 0;
  const throughputCharsPerSec =
    totalLatencyMs > 0 ? Number((totalChars / (totalLatencyMs / 1000)).toFixed(1)) : 0;

  const activeTiers = byTier.filter((t) => t.completedCount > 0);
  const mostEfficientTier =
    activeTiers.length > 0
      ? [...activeTiers].sort((a, b) => a.avgMsPer100Chars - b.avgMsPer100Chars)[0]
      : null;

  const realtimeVerdict =
    avgRealtimeFactor > 0 && avgRealtimeFactor < 1
      ? `síntese mais rápida que o tempo real (RTF ${avgRealtimeFactor.toFixed(2).replace('.', ',')}x)`
      : `fator tempo real médio de ${avgRealtimeFactor.toFixed(2).replace('.', ',')}x`;

  let insight = `Média geral de ${avgLatencyMs.toLocaleString('pt-BR')} ms (${avgMsPer100Chars} ms/100c) com ${realtimeVerdict}.`;
  if (mostEfficientTier && activeTiers.length >= 2) {
    insight += ` Maior eficiência por volume na faixa ${mostEfficientTier.label} (${mostEfficientTier.avgMsPer100Chars} ms/100c).`;
  }
  if (byQuality.length === 2) {
    const studioRow = byQuality.find((q) => q.quality === 'studio');
    const standardRow = byQuality.find((q) => q.quality === 'standard');
    if (studioRow && standardRow && studioRow.avgLatencyMs > 0) {
      const diffPct = Math.round(
        ((studioRow.avgLatencyMs - standardRow.avgLatencyMs) / studioRow.avgLatencyMs) * 100
      );
      if (diffPct > 0) {
        insight += ` Perfil Rápida reduziu a latência média em ${diffPct}% frente ao perfil Estúdio.`;
      } else if (diffPct < 0) {
        insight += ` Perfil Estúdio apresentou latência ${Math.abs(diffPct)}% menor que o perfil Rápida nesta rodada.`;
      }
    }
  }

  return {
    totalJobs: jobs.length,
    completedJobs: completed.length,
    failedJobs,
    cancelledJobs,
    pendingJobs,
    totalChars,
    totalWords,
    totalDurationSeconds: Number(totalDurationSeconds.toFixed(2)),
    totalBytes,
    totalLatencyMs,
    avgLatencyMs,
    minLatencyMs: latencies[0] ?? 0,
    maxLatencyMs: latencies[latencies.length - 1] ?? 0,
    p95LatencyMs: Math.round(percentile(latencies, 0.95)),
    avgMsPer100Chars,
    avgRealtimeFactor,
    throughputCharsPerSec,
    byTier,
    byQuality,
    insight,
  };
}

export function buildBenchmarkJsonReport(
  options: BenchmarkRunOptions,
  jobs: BenchmarkJob[],
  wallClockMs: number
): string {
  const summary = computeBenchmarkSummary(jobs);
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      source: 'VoxCPM2 Automated Legal Efficiency Benchmark',
      configuration: options,
      wallClockMs,
      summary,
      runs: jobs.map(({ blobUrl: _blobUrl, ...rest }) => rest),
    },
    null,
    2
  );
}

const BENCHMARK_CSV_HEADERS = [
  'job_id',
  'case_id',
  'title',
  'category',
  'size_bucket',
  'quality',
  'repetition',
  'status',
  'char_count',
  'word_count',
  'duration_seconds',
  'latency_ms',
  'client_roundtrip_ms',
  'ms_per_100_chars',
  'chars_per_second',
  'realtime_factor',
  'byte_size',
  'clip_id',
  'error_message',
];

export function buildBenchmarkCsvReport(jobs: BenchmarkJob[]): string {
  const rows = [BENCHMARK_CSV_HEADERS.join(',')];
  for (const job of jobs) {
    const values = [
      job.jobId,
      job.caseId,
      job.title,
      job.category,
      job.sizeBucket,
      job.quality,
      job.repetition,
      job.status,
      job.charCount,
      job.wordCount,
      job.durationSeconds ?? '',
      job.latencyMs ?? '',
      job.clientRoundtripMs ?? '',
      job.msPer100Chars ?? '',
      job.charsPerSecond ?? '',
      job.realtimeFactor ?? '',
      job.byteSize ?? '',
      job.clipId ?? '',
      job.errorMessage ?? '',
    ];
    rows.push(values.map(escapeCsvCell).join(','));
  }
  return `\uFEFF${rows.join('\r\n')}`;
}
