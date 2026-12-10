import React, { useEffect, useMemo, useState } from 'react';
import { AudioLines, BookOpen, Clock, Code2, Gauge, Menu, Mic2, X } from 'lucide-react';
import {
  type ExpressivenessPreset,
  type OutputFormat,
  type PacePreset,
  type QualityMode,
} from './lib/ttsConfig';
import { BUILTIN_VOICES, DEFAULT_VOICE_ID, type VoiceProfile } from './lib/voices';
import type { ActiveSection, AudioClipItem, BatchSegmentDraft } from './types/studio';
import { ApiDocsView } from './components/ApiDocsView';
import { BenchmarkView } from './components/BenchmarkView';
import { HistoryView } from './components/HistoryView';
import { StudioView } from './components/StudioView';
import { VoiceCatalogView } from './components/VoiceCatalogView';

const CUSTOM_VOICES_KEY = 'voxcpm2.customVoices.v1';
const HISTORY_KEY = 'voxcpm2.history.v1';

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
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

const SECTION_LABELS: Record<ActiveSection, string> = {
  studio: 'Estúdio de Áudio',
  benchmark: 'Benchmark em Lote',
  voices: 'Catálogo de Vozes',
  api: 'API & Documentação',
  history: 'Histórico & Eficiência',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('studio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [customVoices, setCustomVoices] = useState<VoiceProfile[]>(() =>
    loadStoredJson<VoiceProfile[]>(CUSTOM_VOICES_KEY, [])
  );
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(DEFAULT_VOICE_ID);

  const allVoices = useMemo(() => [...BUILTIN_VOICES, ...customVoices], [customVoices]);
  const selectedVoice = useMemo(
    () => allVoices.find((v) => v.id === selectedVoiceId) ?? BUILTIN_VOICES[0],
    [allVoices, selectedVoiceId]
  );

  // Studio synthesis state
  const [text, setText] = useState<string>(BUILTIN_VOICES[0].sampleText);
  const [scenarioLabel, setScenarioLabel] = useState<string>('');
  const [customStyle, setCustomStyle] = useState<string>('');
  const [quality, setQuality] = useState<QualityMode>('studio');
  const [format, setFormat] = useState<OutputFormat>('base64');
  const [pace, setPace] = useState<PacePreset>('natural');
  const [expressiveness, setExpressiveness] = useState<ExpressivenessPreset>('equilibrada');

  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [history, setHistory] = useState<AudioClipItem[]>(() =>
    loadStoredJson<AudioClipItem[]>(HISTORY_KEY, [])
  );
  const [currentClip, setCurrentClip] = useState<AudioClipItem | null>(() => {
    const initial = loadStoredJson<AudioClipItem[]>(HISTORY_KEY, []);
    return initial[0] ?? null;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_VOICES_KEY, JSON.stringify(customVoices));
    } catch {
      // Ignore storage quota errors
    }
  }, [customVoices]);

  useEffect(() => {
    try {
      // Persist metadata without ephemeral object URLs (up to 200 efficiency lab runs)
      const serializable = history.slice(0, 200).map(({ blobUrl: _blobUrl, ...rest }) => rest);
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const registerClip = (clip: AudioClipItem) => {
    setCurrentClip(clip);
    setHistory((prev) => [clip, ...prev.filter((item) => item.id !== clip.id)].slice(0, 200));
  };

  const handleSynthesizeSingle = async () => {
    const trimmed = text.trim();
    if (!trimmed) {
      setStudioError('Informe o texto que deseja converter em áudio antes de continuar.');
      return;
    }

    setIsSynthesizing(true);
    setStudioError(null);

    try {
      const response = await fetch('/api/v1/audio/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'single',
          text: trimmed,
          voice: selectedVoice.id,
          baseVoice: selectedVoice.prebuiltVoice,
          voiceDesign: selectedVoice.isCustom ? selectedVoice.defaultStyle : undefined,
          style: customStyle.trim() || undefined,
          quality,
          pace,
          expressiveness,
          format: 'base64',
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        setStudioError(payload?.error || 'Erro ao sintetizar áudio no servidor.');
        return;
      }

      const blobUrl = payload.audioBase64 ? base64ToBlobUrl(payload.audioBase64, 'audio/wav') : undefined;
      registerClip({
        id: payload.id,
        mode: 'single',
        text: trimmed,
        scenarioLabel: scenarioLabel.trim() || undefined,
        voiceId: payload.voice,
        voiceName: selectedVoice.name,
        quality: payload.quality,
        pace,
        expressiveness,
        charCount: trimmed.length,
        sampleRate: payload.sampleRate,
        durationSeconds: payload.durationSeconds,
        byteSize: payload.byteSize,
        latencyMs: payload.latencyMs,
        createdAt: payload.createdAt,
        audioUrl: payload.audioUrl,
        blobUrl,
        waveform: payload.waveform ?? [],
      });
    } catch {
      setStudioError('Falha de conexão com a API local. Verifique se o servidor está ativo.');
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleSynthesizeDialogue = async (params: {
    script: string;
    speakerAName: string;
    speakerAVoiceId: string;
    speakerBName: string;
    speakerBVoiceId: string;
  }) => {
    const trimmed = params.script.trim();
    if (!trimmed) {
      setStudioError('Escreva ao menos uma fala no roteiro de diálogo.');
      return;
    }

    const voiceA = allVoices.find((v) => v.id === params.speakerAVoiceId) ?? BUILTIN_VOICES[0];
    const voiceB = allVoices.find((v) => v.id === params.speakerBVoiceId) ?? BUILTIN_VOICES[3];

    setIsSynthesizing(true);
    setStudioError(null);

    try {
      const response = await fetch('/api/v1/audio/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'dialogue',
          text: trimmed,
          quality: 'studio',
          format: 'base64',
          speakers: [
            {
              speaker: params.speakerAName.trim() || 'Ana',
              voice: voiceA.id,
              baseVoice: voiceA.prebuiltVoice,
              style: voiceA.defaultStyle,
            },
            {
              speaker: params.speakerBName.trim() || 'Lucas',
              voice: voiceB.id,
              baseVoice: voiceB.prebuiltVoice,
              style: voiceB.defaultStyle,
            },
          ],
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        setStudioError(payload?.error || 'Erro ao sintetizar diálogo com duas vozes.');
        return;
      }

      const blobUrl = payload.audioBase64 ? base64ToBlobUrl(payload.audioBase64, 'audio/wav') : undefined;
      registerClip({
        id: payload.id,
        mode: 'dialogue',
        text: trimmed,
        scenarioLabel: scenarioLabel.trim() || 'Diálogo 2 Vozes',
        voiceId: payload.voice,
        voiceName: `${params.speakerAName} (${voiceA.name}) & ${params.speakerBName} (${voiceB.name})`,
        quality: 'studio',
        charCount: trimmed.length,
        sampleRate: payload.sampleRate,
        durationSeconds: payload.durationSeconds,
        byteSize: payload.byteSize,
        latencyMs: payload.latencyMs,
        createdAt: payload.createdAt,
        audioUrl: payload.audioUrl,
        blobUrl,
        waveform: payload.waveform ?? [],
      });
    } catch {
      setStudioError('Falha de conexão com a API local ao gerar diálogo.');
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleSynthesizeBatch = async (segments: BatchSegmentDraft[], concat: boolean) => {
    const nonEmpty = segments.filter((s) => s.text.trim().length > 0);
    if (nonEmpty.length === 0) {
      setStudioError('Preencha o texto de ao menos um segmento do lote.');
      return;
    }

    setIsSynthesizing(true);
    setStudioError(null);

    try {
      const items = nonEmpty.map((seg) => {
        const voice = allVoices.find((v) => v.id === seg.voiceId) ?? BUILTIN_VOICES[0];
        return {
          text: seg.text.trim(),
          voice: voice.id,
          baseVoice: voice.prebuiltVoice,
          voiceDesign: voice.isCustom ? voice.defaultStyle : undefined,
          quality: 'studio',
        };
      });

      const response = await fetch('/api/v1/audio/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ concat, items }),
      });

      const payload = await response.json();
      if (!response.ok) {
        setStudioError(payload?.error || 'Erro ao processar síntese em lote.');
        return;
      }

      const blobUrl = payload.audioBase64 ? base64ToBlobUrl(payload.audioBase64, 'audio/wav') : undefined;
      const joinedText = nonEmpty.map((s) => s.text.trim()).join(' / ');
      registerClip({
        id: payload.id,
        mode: 'batch',
        text: joinedText,
        scenarioLabel: scenarioLabel.trim() || `Lote (${nonEmpty.length} segs)`,
        voiceId: 'batch-multivoz',
        voiceName: `Lote Multivoz (${nonEmpty.length} segmentos)`,
        quality: 'studio',
        charCount: nonEmpty.reduce((acc, s) => acc + s.text.trim().length, 0),
        sampleRate: payload.sampleRate,
        durationSeconds: payload.durationSeconds,
        byteSize: payload.byteSize,
        latencyMs: payload.latencyMs,
        createdAt: payload.createdAt,
        audioUrl: payload.audioUrl,
        blobUrl,
        waveform: payload.waveform ?? [],
      });
    } catch {
      setStudioError('Falha de conexão com a API ao processar o lote.');
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handlePreviewVoice = async (voice: VoiceProfile) => {
    setPreviewingVoiceId(voice.id);
    setPreviewError(null);
    try {
      const response = await fetch('/api/v1/audio/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'single',
          text: voice.sampleText,
          voice: voice.id,
          baseVoice: voice.prebuiltVoice,
          voiceDesign: voice.isCustom ? voice.defaultStyle : undefined,
          quality: voice.qualityTier,
          format: 'base64',
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setPreviewError(payload?.error || 'Não foi possível gerar a amostra de voz.');
        return;
      }

      const blobUrl = payload.audioBase64 ? base64ToBlobUrl(payload.audioBase64, 'audio/wav') : payload.audioUrl;
      registerClip({
        id: payload.id,
        mode: 'single',
        text: voice.sampleText,
        scenarioLabel: 'Amostra do Catálogo',
        voiceId: voice.id,
        voiceName: voice.name,
        quality: payload.quality,
        charCount: voice.sampleText.length,
        sampleRate: payload.sampleRate,
        durationSeconds: payload.durationSeconds,
        byteSize: payload.byteSize,
        latencyMs: payload.latencyMs,
        createdAt: payload.createdAt,
        audioUrl: payload.audioUrl,
        blobUrl,
        waveform: payload.waveform ?? [],
      });

      const audio = new Audio(blobUrl);
      await audio.play().catch(() => {
        // Autoplay restriction handled gracefully; audio is also in the Studio player
      });
    } catch {
      setPreviewError('Falha de conexão ao gerar amostra de áudio.');
    } finally {
      setPreviewingVoiceId(null);
    }
  };

  const navItems: { id: ActiveSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'studio', label: 'Estúdio de Áudio', icon: Mic2 },
    { id: 'benchmark', label: 'Benchmark em Lote', icon: Gauge },
    { id: 'voices', label: 'Catálogo de Vozes', icon: BookOpen },
    { id: 'api', label: 'API & Docs', icon: Code2 },
    { id: 'history', label: 'Histórico', icon: Clock },
  ];

  const handleSelectNav = (id: ActiveSection) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-200 bg-white">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              handleSelectNav('studio');
            }}
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <AudioLines className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
            <span>VoxCPM2</span>
          </a>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'history' && history.length > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {history.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">Voz ativa no estúdio</p>
            <p className="text-sm font-semibold text-slate-900 truncate">{selectedVoice.name}</p>
            <p className="text-xs text-slate-500 truncate">{selectedVoice.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => handleSelectNav('voices')}
            className="mt-3 w-full px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            Trocar voz
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="inline-flex items-center gap-2 text-base font-bold text-slate-900">
                <AudioLines className="w-5 h-5 text-blue-700" aria-hidden="true" />
                <span>VoxCPM2</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Navegação móvel" className="flex-1 p-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                      active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Localização atual" className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-900 lg:hidden whitespace-nowrap">VoxCPM2</span>
              <span className="hidden lg:inline text-slate-400 whitespace-nowrap">VoxCPM2</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="text-sm font-semibold text-slate-900 truncate">
                {SECTION_LABELS[activeSection]}
              </h1>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeSection !== 'api' ? (
              <button
                type="button"
                onClick={() => handleSelectNav('api')}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explorar API REST
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSelectNav('studio')}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Abrir Estúdio
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeSection === 'studio' && (
            <StudioView
              voices={allVoices}
              selectedVoice={selectedVoice}
              onSelectVoiceId={(id) => {
                setSelectedVoiceId(id);
                setCustomStyle('');
              }}
              onOpenVoiceCatalog={() => handleSelectNav('voices')}
              text={text}
              onTextChange={setText}
              scenarioLabel={scenarioLabel}
              onScenarioLabelChange={setScenarioLabel}
              customStyle={customStyle}
              onCustomStyleChange={setCustomStyle}
              quality={quality}
              onQualityChange={setQuality}
              format={format}
              onFormatChange={setFormat}
              pace={pace}
              onPaceChange={setPace}
              expressiveness={expressiveness}
              onExpressivenessChange={setExpressiveness}
              currentClip={currentClip}
              isSynthesizing={isSynthesizing}
              errorMessage={studioError}
              onClearError={() => setStudioError(null)}
              onSynthesizeSingle={handleSynthesizeSingle}
              onSynthesizeDialogue={handleSynthesizeDialogue}
              onSynthesizeBatch={handleSynthesizeBatch}
            />
          )}

          {activeSection === 'benchmark' && (
            <BenchmarkView
              voices={allVoices}
              selectedVoice={selectedVoice}
              onSelectVoiceId={(id) => {
                setSelectedVoiceId(id);
                setCustomStyle('');
              }}
              onRegisterClip={registerClip}
              onOpenClipInStudio={(clip) => {
                setCurrentClip(clip);
                setText(clip.text);
                setScenarioLabel(clip.scenarioLabel ?? '');
                handleSelectNav('studio');
              }}
              onGoToHistory={() => handleSelectNav('history')}
            />
          )}

          {activeSection === 'voices' && (
            <VoiceCatalogView
              voices={allVoices}
              selectedVoiceId={selectedVoice.id}
              onSelectVoiceForStudio={(voice) => {
                setSelectedVoiceId(voice.id);
                setCustomStyle('');
                setText(voice.sampleText);
                handleSelectNav('studio');
              }}
              onPreviewVoice={handlePreviewVoice}
              previewingVoiceId={previewingVoiceId}
              previewError={previewError}
              onClearPreviewError={() => setPreviewError(null)}
              onAddCustomVoice={(voice) => {
                setCustomVoices((prev) => [...prev, voice]);
                setSelectedVoiceId(voice.id);
              }}
              onDeleteCustomVoice={(id) => {
                setCustomVoices((prev) => prev.filter((v) => v.id !== id));
                if (selectedVoiceId === id) {
                  setSelectedVoiceId(DEFAULT_VOICE_ID);
                }
              }}
            />
          )}

          {activeSection === 'api' && (
            <ApiDocsView selectedVoice={selectedVoice} quality={quality} format={format} />
          )}

          {activeSection === 'history' && (
            <HistoryView
              clips={history}
              activeClipId={currentClip?.id ?? null}
              onPlayClip={(clip) => {
                setCurrentClip(clip);
                handleSelectNav('studio');
              }}
              onReuseInStudio={(clip) => {
                setText(clip.text);
                setScenarioLabel(clip.scenarioLabel ?? '');
                if (allVoices.some((v) => v.id === clip.voiceId)) {
                  setSelectedVoiceId(clip.voiceId);
                }
                handleSelectNav('studio');
              }}
              onDeleteClip={(id) => {
                setHistory((prev) => prev.filter((c) => c.id !== id));
                if (currentClip?.id === id) {
                  setCurrentClip(null);
                }
              }}
              onClearAll={() => {
                setHistory([]);
                setCurrentClip(null);
              }}
              onGoToStudio={() => handleSelectNav('studio')}
              onGoToBenchmark={() => handleSelectNav('benchmark')}
            />
          )}
        </main>
      </div>
    </div>
  );
}
