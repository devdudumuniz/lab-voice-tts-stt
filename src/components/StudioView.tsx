import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, Code2, Copy, Layers, Loader2, Mic2, Plus, Trash2, Users } from 'lucide-react';
import {
  buildCodeSnippet,
  MAX_BATCH_ITEMS,
  MAX_TEXT_LENGTH,
  type ExpressivenessPreset,
  type OutputFormat,
  type PacePreset,
  type QualityMode,
} from '../lib/ttsConfig';
import { DEFAULT_VOICE_ID, type VoiceProfile } from '../lib/voices';
import type { AudioClipItem, BatchSegmentDraft, StudioMode } from '../types/studio';
import { AudioPlayer } from './AudioPlayer';

interface StudioViewProps {
  voices: VoiceProfile[];
  selectedVoice: VoiceProfile;
  onSelectVoiceId: (id: string) => void;
  onOpenVoiceCatalog: () => void;
  text: string;
  onTextChange: (value: string) => void;
  scenarioLabel: string;
  onScenarioLabelChange: (value: string) => void;
  customStyle: string;
  onCustomStyleChange: (value: string) => void;
  quality: QualityMode;
  onQualityChange: (q: QualityMode) => void;
  format: OutputFormat;
  onFormatChange: (f: OutputFormat) => void;
  pace: PacePreset;
  onPaceChange: (p: PacePreset) => void;
  expressiveness: ExpressivenessPreset;
  onExpressivenessChange: (e: ExpressivenessPreset) => void;
  currentClip: AudioClipItem | null;
  isSynthesizing: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  onSynthesizeSingle: () => Promise<void>;
  onSynthesizeDialogue: (params: {
    script: string;
    speakerAName: string;
    speakerAVoiceId: string;
    speakerBName: string;
    speakerBVoiceId: string;
  }) => Promise<void>;
  onSynthesizeBatch: (segments: BatchSegmentDraft[], concat: boolean) => Promise<void>;
}

const SAMPLE_SCRIPTS = [
  {
    label: 'Curto (~100c)',
    scenario: 'Advocacia · Boas-vindas URA',
    text: 'Olá! Seja muito bem-vindo ao nosso escritório de advocacia. Como posso acolher e orientar você hoje?',
  },
  {
    label: 'Médio (~365c)',
    scenario: 'Advocacia · Confirmação de Consulta',
    text: 'Olá! Passando para confirmar o seu atendimento jurídico amanhã, às quinze horas, por videochamada ou presencialmente no escritório. Para agilizar a nossa conversa com o advogado responsável, se puder, deixe separados um documento com foto e os comprovantes relacionados ao seu caso. Qualquer imprevisto, basta responder esta mensagem que remarcamos com todo cuidado.',
  },
  {
    label: 'Longo (~910c)',
    scenario: 'Advocacia · Atualização Processual',
    text: 'Olá! Tudo bem com você? Estou entrando em contato pela equipe de atendimento ao cliente do escritório para trazer uma atualização importante sobre o andamento do seu processo. Nesta semana, o juiz analisou a manifestação que protocolamos e abriu prazo para a outra parte apresentar a resposta oficial nos autos. Isso é um passo previsto e muito positivo dentro da estratégia que traçamos desde o início, pois demonstra que o processo está avançando regularmente. Neste momento, você não precisa enviar nenhum documento adicional nem comparecer ao fórum. Nossa equipe jurídica segue acompanhando cada movimentação diariamente e, assim que houver uma nova decisão ou definição de audiência, voltaremos a avisar você imediatamente. Se surgir qualquer dúvida sobre essa etapa ou sobre os próximos prazos, pode enviar uma mensagem ou um áudio por aqui que teremos prazer em explicar tudo em detalhes.',
  },
  {
    label: 'Extenso (~1.920c)',
    scenario: 'Advocacia · Boas-vindas e Jornada do Cliente',
    text: 'Olá! Seja muito bem-vindo ao nosso escritório de advocacia. É uma grande satisfação receber você como cliente e poder conduzir o seu caso com transparência, acolhimento e rigor técnico. Preparamos este áudio de boas-vindas para explicar, de forma simples e clara, como funciona cada etapa do nosso atendimento daqui para frente.\n\nNo primeiro passo, nossa equipe jurídica realiza a análise completa dos documentos que você enviou e organiza todo o histórico do caso em um dossiê seguro. Todas as informações compartilhadas conosco são protegidas por sigilo profissional rigoroso e pela Lei Geral de Proteção de Dados, garantindo tranquilidade absoluta em cada conversa. Caso falte algum comprovante, contrato ou certidão, nossa equipe de relacionamento entrará em contato indicando exatamente o que precisamos e como enviar pelo celular, sem burocracia.\n\nNa segunda etapa, após a assinatura do contrato de honorários e da procuração, protocolamos o pedido ou a defesa técnica conforme a estratégia definida na nossa consulta. Sabemos que esperar o andamento de uma demanda jurídica pode gerar ansiedade; por isso, assumimos o compromisso de nunca deixar você sem resposta. Sempre que houver uma movimentação relevante no processo, uma intimação ou um agendamento de audiência, você receberá um resumo claro em linguagem acessível, sem termos jurídicos difíceis.\n\nAlém disso, nosso canal de atendimento ao cliente funciona de segunda a sexta-feira, das nove às dezoito horas, para esclarecer dúvidas, receber novos documentos e agendar reuniões de alinhamento com o advogado responsável sempre que necessário. Obrigada pela confiança em nosso trabalho. Estamos ao seu lado em cada passo dessa jornada.',
  },
];

const DEFAULT_DIALOGUE = `Clara: Olá, senhor Ricardo! <breath> Seja muito bem-vindo ao atendimento do nosso escritório de advocacia. Como posso ajudar hoje?
Ricardo: Olá, doutora Clara! |mhm| Eu recebi uma notificação trabalhista e queria entender quais documentos preciso separar para a primeira consulta.
Clara: Fique tranquilo, vamos organizar tudo juntos. Basta trazer um documento com foto, a notificação recebida e os comprovantes mais recentes. Posso agendar seu atendimento ainda para esta semana?`;

const VOCAL_CUES = [
  { label: 'Respiração', token: '<breath>' },
  { label: 'Risada leve', token: '<laugh>' },
  { label: 'Confirmação (mhm)', token: '|mhm|' },
  { label: 'Concordância (yeah)', token: '|yeah|' },
];

export function StudioView({
  voices,
  selectedVoice,
  onSelectVoiceId,
  onOpenVoiceCatalog,
  text,
  onTextChange,
  scenarioLabel,
  onScenarioLabelChange,
  customStyle,
  onCustomStyleChange,
  quality,
  onQualityChange,
  format,
  onFormatChange,
  pace,
  onPaceChange,
  expressiveness,
  onExpressivenessChange,
  currentClip,
  isSynthesizing,
  errorMessage,
  onClearError,
  onSynthesizeSingle,
  onSynthesizeDialogue,
  onSynthesizeBatch,
}: StudioViewProps) {
  const [mode, setMode] = useState<StudioMode>('single');
  const [showApiSnippet, setShowApiSnippet] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // Dialogue state
  const [speakerAName, setSpeakerAName] = useState('Clara');
  const [speakerAVoiceId, setSpeakerAVoiceId] = useState(DEFAULT_VOICE_ID);
  const [speakerBName, setSpeakerBName] = useState('Ricardo');
  const [speakerBVoiceId, setSpeakerBVoiceId] = useState('apresentador-dinamico');
  const [dialogueScript, setDialogueScript] = useState(DEFAULT_DIALOGUE);

  // Batch state
  const [batchConcat, setBatchConcat] = useState(true);
  const [batchSegments, setBatchSegments] = useState<BatchSegmentDraft[]>([
    {
      id: 'seg-1',
      voiceId: DEFAULT_VOICE_ID,
      text: 'Olá! Aqui é a equipe de relacionamento do nosso escritório de advocacia. Recebemos seus documentos com sucesso e já encaminhamos para análise jurídica.',
    },
    {
      id: 'seg-2',
      voiceId: 'locutor-institucional',
      text: 'Lembramos que todos os dados enviados permanecem sob sigilo profissional e que nossa equipe retornará em até vinte e quatro horas úteis com os próximos passos.',
    },
  ]);

  const apiOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const liveSnippet = useMemo(
    () =>
      buildCodeSnippet('curl', apiOrigin, {
        text: text.trim() || selectedVoice.sampleText,
        voice: selectedVoice.id,
        voiceDesign: selectedVoice.isCustom ? selectedVoice.defaultStyle : undefined,
        style: customStyle.trim() || undefined,
        quality,
        format,
      }),
    [apiOrigin, text, selectedVoice, customStyle, quality, format]
  );

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(liveSnippet);
      setCopiedSnippet(true);
      window.setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleInsertCue = (token: string) => {
    setDialogueScript((prev) => `${prev.trimEnd()} ${token} `);
  };

  const handleAddBatchSegment = () => {
    if (batchSegments.length >= MAX_BATCH_ITEMS) return;
    setBatchSegments((prev) => [
      ...prev,
      {
        id: `seg-${Date.now()}`,
        voiceId: voices[prev.length % voices.length]?.id ?? DEFAULT_VOICE_ID,
        text: '',
      },
    ]);
  };

  const handleRemoveBatchSegment = (id: string) => {
    if (batchSegments.length <= 1) return;
    setBatchSegments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    if (mode === 'single') {
      await onSynthesizeSingle();
    } else if (mode === 'dialogue') {
      await onSynthesizeDialogue({
        script: dialogueScript,
        speakerAName,
        speakerAVoiceId,
        speakerBName,
        speakerBVoiceId,
      });
    } else {
      await onSynthesizeBatch(batchSegments, batchConcat);
    }
  };

  return (
    <div className="space-y-6">
      {/* Studio Mode Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Modo de síntese de áudio"
          className="inline-flex max-w-full overflow-x-auto items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'single'}
            onClick={() => {
              setMode('single');
              onClearError();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'single'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Mic2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Voz Única</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'dialogue'}
            onClick={() => {
              setMode('dialogue');
              onClearError();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'dialogue'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Diálogo (2 Vozes)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'batch'}
            onClick={() => {
              setMode('batch');
              onClearError();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'batch'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Lote Multivoz</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowApiSnippet((v) => !v)}
          aria-expanded={showApiSnippet}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{showApiSnippet ? 'Ocultar chamada API' : 'Ver chamada API'}</span>
        </button>
      </div>

      {/* Main Two-Column Workbench */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Primary Editor Column */}
        <div className="xl:col-span-8 space-y-5">
          {mode === 'single' && (
            <div className="border border-slate-200 bg-white rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Roteiro de Síntese</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Voz ativa: <strong className="font-medium text-slate-800">{selectedVoice.name}</strong> ·{' '}
                    {selectedVoice.subtitle} · 24 kHz WAV
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {SAMPLE_SCRIPTS.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      onClick={() => {
                        onTextChange(sample.text);
                        onScenarioLabelChange(sample.scenario);
                        onClearError();
                      }}
                      className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor="studio-scenario-label"
                  className="text-xs font-medium text-slate-600 whitespace-nowrap"
                >
                  Cenário de teste (opcional)
                </label>
                <input
                  id="studio-scenario-label"
                  type="text"
                  maxLength={80}
                  value={scenarioLabel}
                  onChange={(e) => onScenarioLabelChange(e.target.value)}
                  placeholder="Ex.: URA Curta, Narração 1k chars, Atendimento Estúdio..."
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="studio-text-input" className="sr-only">
                  Texto para sintetizar em áudio
                </label>
                <textarea
                  id="studio-text-input"
                  rows={7}
                  value={text}
                  onChange={(e) => {
                    onTextChange(e.target.value);
                    if (errorMessage) onClearError();
                  }}
                  placeholder="Digite ou cole o texto que deseja transformar em áudio de alta qualidade..."
                  className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50/40 px-4 py-3 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/15 transition-colors"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Suporta português do Brasil, inglês e espanhol com pontuação expressiva natural.
                  </span>
                  <div className="flex items-center gap-3">
                    {text.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onTextChange('');
                          onClearError();
                        }}
                        className="text-slate-500 hover:text-slate-800 underline underline-offset-2 cursor-pointer"
                      >
                        Limpar texto
                      </button>
                    )}
                    <span
                      className={`font-mono tabular-nums ${
                        text.length > MAX_TEXT_LENGTH ? 'text-red-600 font-semibold' : 'text-slate-500'
                      }`}
                    >
                      {text.length.toLocaleString('pt-BR')} / {MAX_TEXT_LENGTH.toLocaleString('pt-BR')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {mode === 'dialogue' && (
            <div className="border border-slate-200 bg-white rounded-xl p-5 space-y-5">
              <div className="pb-4 border-b border-slate-100">
                <h2 className="text-base font-semibold text-slate-900">Roteiro de Diálogo com Duas Vozes</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Escreva cada fala precedida pelo nome do participante (ex.: <span className="font-mono">Ana: Olá!</span>) com suporte a respirações e reações naturais.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label htmlFor="speaker-a-name" className="block text-xs font-medium text-slate-700">
                    Participante A
                  </label>
                  <input
                    id="speaker-a-name"
                    type="text"
                    value={speakerAName}
                    onChange={(e) => setSpeakerAName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                  />
                  <label htmlFor="speaker-a-voice" className="sr-only">
                    Voz do Participante A
                  </label>
                  <select
                    id="speaker-a-voice"
                    value={speakerAVoiceId}
                    onChange={(e) => setSpeakerAVoiceId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
                  >
                    {voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.gender})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label htmlFor="speaker-b-name" className="block text-xs font-medium text-slate-700">
                    Participante B
                  </label>
                  <input
                    id="speaker-b-name"
                    type="text"
                    value={speakerBName}
                    onChange={(e) => setSpeakerBName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                  />
                  <label htmlFor="speaker-b-voice" className="sr-only">
                    Voz do Participante B
                  </label>
                  <select
                    id="speaker-b-voice"
                    value={speakerBVoiceId}
                    onChange={(e) => setSpeakerBVoiceId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
                  >
                    {voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.gender})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="dialogue-script-input" className="text-xs font-medium text-slate-700">
                    Falas do diálogo
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {VOCAL_CUES.map((cue) => (
                      <button
                        key={cue.token}
                        type="button"
                        onClick={() => handleInsertCue(cue.token)}
                        className="px-2 py-1 text-xs font-mono text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        + {cue.label}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  id="dialogue-script-input"
                  rows={7}
                  value={dialogueScript}
                  onChange={(e) => {
                    setDialogueScript(e.target.value);
                    if (errorMessage) onClearError();
                  }}
                  className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50/40 px-4 py-3 text-sm leading-relaxed font-mono text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                />
              </div>
            </div>
          )}

          {mode === 'batch' && (
            <div className="border border-slate-200 bg-white rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Síntese em Lote com Múltiplas Vozes</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Envie até {MAX_BATCH_ITEMS} segmentos com vozes distintas via <span className="font-mono">POST /api/v1/audio/batch</span>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddBatchSegment}
                  disabled={batchSegments.length >= MAX_BATCH_ITEMS}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Adicionar segmento</span>
                </button>
              </div>

              <div className="space-y-4">
                {batchSegments.map((seg, idx) => (
                  <div
                    key={seg.id}
                    className="pb-4 border-b border-slate-100 last:border-b-0 last:pb-0 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-mono font-medium text-slate-500 tabular-nums">
                        Segmento {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="flex items-center gap-2">
                        <label htmlFor={`batch-voice-${seg.id}`} className="sr-only">
                          Voz do segmento {idx + 1}
                        </label>
                        <select
                          id={`batch-voice-${seg.id}`}
                          value={seg.voiceId}
                          onChange={(e) => {
                            const nextVoice = e.target.value;
                            setBatchSegments((prev) =>
                              prev.map((item) => (item.id === seg.id ? { ...item, voiceId: nextVoice } : item))
                            );
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
                        >
                          {voices.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name}
                            </option>
                          ))}
                        </select>
                        {batchSegments.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveBatchSegment(seg.id)}
                            aria-label={`Remover segmento ${idx + 1}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                    <label htmlFor={`batch-text-${seg.id}`} className="sr-only">
                      Texto do segmento {idx + 1}
                    </label>
                    <textarea
                      id={`batch-text-${seg.id}`}
                      rows={2}
                      value={seg.text}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBatchSegments((prev) =>
                          prev.map((item) => (item.id === seg.id ? { ...item, text: val } : item))
                        );
                      }}
                      placeholder="Texto deste segmento..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={batchConcat}
                  onChange={(e) => setBatchConcat(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                />
                <span>Concatenar todos os segmentos em um único arquivo WAV contínuo (24 kHz)</span>
              </label>
            </div>
          )}

          {/* Inline Error Banner */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-red-900">Não foi possível concluir a síntese</p>
                <p className="text-xs text-red-700 mt-0.5">{errorMessage}</p>
              </div>
              <button
                type="button"
                onClick={onClearError}
                className="text-xs font-medium text-red-700 hover:text-red-900 underline underline-offset-2 shrink-0 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-slate-500">
              Endpoint ativo:{' '}
              <span className="font-mono text-slate-700">
                POST {mode === 'batch' ? '/api/v1/audio/batch' : '/api/v1/audio/speech'}
              </span>
            </p>

            <button
              type="submit"
              disabled={isSynthesizing}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 cursor-pointer"
            >
              {isSynthesizing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Gerando áudio...</span>
                </>
              ) : (
                <span>
                  {mode === 'batch'
                    ? 'Sintetizar Lote'
                    : mode === 'dialogue'
                      ? 'Gerar Diálogo'
                      : 'Gerar Áudio'}
                </span>
              )}
            </button>
          </div>

          {/* Collapsible Live API Snippet */}
          {showApiSnippet && (
            <div className="border border-slate-200 bg-slate-900 text-slate-100 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-mono text-slate-300">
                  Requisição cURL equivalente para a voz {selectedVoice.id}
                </span>
                <button
                  type="button"
                  onClick={handleCopySnippet}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedSnippet ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiar cURL</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="text-xs font-mono leading-relaxed text-slate-200 overflow-x-auto whitespace-pre-wrap">
                {liveSnippet}
              </pre>
            </div>
          )}

          {/* Output Audio Player */}
          <AudioPlayer clip={currentClip} isLoading={isSynthesizing} />
        </div>

        {/* Right Acoustic Configuration Rail */}
        <aside className="xl:col-span-4 border border-slate-200 bg-white rounded-xl p-5 space-y-5">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Configuração Vocal</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ajuste voz, direção de estilo e formato da API
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenVoiceCatalog}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ver catálogo
            </button>
          </div>

          {/* Voice Selector */}
          <div className="space-y-1.5">
            <label htmlFor="studio-voice-select" className="block text-xs font-medium text-slate-700">
              Voz selecionada
            </label>
            <select
              id="studio-voice-select"
              value={selectedVoice.id}
              onChange={(e) => onSelectVoiceId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} {v.featured ? '(Padrão)' : `· ${v.gender}`}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 leading-relaxed pt-0.5">{selectedVoice.description}</p>
          </div>

          {/* Quality Segmented Control */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">Perfil de síntese</span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => onQualityChange('studio')}
                className={`py-1.5 px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  quality === 'studio'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Estúdio
              </button>
              <button
                type="button"
                onClick={() => onQualityChange('standard')}
                className={`py-1.5 px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  quality === 'standard'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Rápida
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {quality === 'studio'
                ? 'Voz desenhada com máxima expressividade e nuances.'
                : 'Síntese ágil otimizada para baixa latência e alto volume.'}
            </p>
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
                  onClick={() => onPaceChange(item.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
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
                  onClick={() => onExpressivenessChange(item.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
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

          {/* Direction Prompt */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="style-direction-input" className="text-xs font-medium text-slate-700">
                Direção vocal personalizada
              </label>
              {customStyle && (
                <button
                  type="button"
                  onClick={() => onCustomStyleChange('')}
                  className="text-xs text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  Restaurar padrão
                </button>
              )}
            </div>
            <textarea
              id="style-direction-input"
              rows={4}
              value={customStyle}
              onChange={(e) => onCustomStyleChange(e.target.value)}
              placeholder={selectedVoice.defaultStyle}
              className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          {/* Output format for API snippets */}
          <div className="space-y-1.5 pt-3 border-t border-slate-100">
            <label htmlFor="api-format-select" className="block text-xs font-medium text-slate-700">
              Formato preferencial na API
            </label>
            <select
              id="api-format-select"
              value={format}
              onChange={(e) => onFormatChange(e.target.value as OutputFormat)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-800 focus:border-blue-700 focus:outline-none"
            >
              <option value="base64">base64 — JSON + WAV 24 kHz + URL</option>
              <option value="wav">wav — Fluxo binário RIFF/WAVE</option>
              <option value="pcm">pcm — L16 bruto 24 kHz mono</option>
            </select>
          </div>
        </aside>
      </form>
    </div>
  );
}
