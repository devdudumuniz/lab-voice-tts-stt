import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, Loader2, Play, Plus, Search, Trash2, X } from 'lucide-react';
import {
  PREBUILT_VOICES,
  slugifyVoiceId,
  type PrebuiltVoiceName,
  type VoiceGender,
  type VoiceProfile,
} from '../lib/voices';

interface VoiceCatalogViewProps {
  voices: VoiceProfile[];
  selectedVoiceId: string;
  onSelectVoiceForStudio: (voice: VoiceProfile) => void;
  onPreviewVoice: (voice: VoiceProfile) => Promise<void>;
  previewingVoiceId: string | null;
  previewError: string | null;
  onClearPreviewError: () => void;
  onAddCustomVoice: (voice: VoiceProfile) => void;
  onDeleteCustomVoice: (id: string) => void;
}

type CategoryFilter = 'all' | 'voz-desenhada' | 'estudio' | 'custom';
type GenderFilter = 'all' | VoiceGender;

export function VoiceCatalogView({
  voices,
  selectedVoiceId,
  onSelectVoiceForStudio,
  onPreviewVoice,
  previewingVoiceId,
  previewError,
  onClearPreviewError,
  onAddCustomVoice,
  onDeleteCustomVoice,
}: VoiceCatalogViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('all');
  const [showDesigner, setShowDesigner] = useState(false);

  // Voice designer form state
  const [newName, setNewName] = useState('');
  const [newBaseVoice, setNewBaseVoice] = useState<PrebuiltVoiceName>('Kore');
  const [newGender, setNewGender] = useState<VoiceGender>('Feminina');
  const [newStyle, setNewStyle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newSampleText, setNewSampleText] = useState(
    'Olá! Esta é a minha nova voz desenhada no VoxCPM2, pronta para gerar áudios com naturalidade e alta definição.'
  );
  const [formError, setFormError] = useState<string | null>(null);

  const filteredVoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return voices.filter((voice) => {
      if (categoryFilter === 'custom' && !voice.isCustom) return false;
      if (categoryFilter === 'voz-desenhada' && voice.category !== 'voz-desenhada') return false;
      if (categoryFilter === 'estudio' && voice.category !== 'estudio') return false;
      if (genderFilter !== 'all' && voice.gender !== genderFilter) return false;
      if (!q) return true;
      return (
        voice.name.toLowerCase().includes(q) ||
        voice.id.toLowerCase().includes(q) ||
        voice.description.toLowerCase().includes(q) ||
        voice.defaultStyle.toLowerCase().includes(q)
      );
    });
  }, [voices, search, categoryFilter, genderFilter]);

  const handleCreateVoice = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = newName.trim();
    const trimmedStyle = newStyle.trim();
    if (!trimmedName) {
      setFormError('Informe um nome para a nova voz desenhada.');
      return;
    }
    if (trimmedStyle.length < 10) {
      setFormError('Descreva o timbre, ritmo ou emoção da voz (mínimo de 10 caracteres).');
      return;
    }

    const baseId = slugifyVoiceId(trimmedName);
    const idExists = voices.some((v) => v.id === baseId);
    const finalId = idExists ? `${baseId}-${Date.now().toString().slice(-4)}` : baseId;

    const created: VoiceProfile = {
      id: finalId,
      name: trimmedName,
      subtitle: 'VoxCPM2 · Voz desenhada personalizada',
      gender: newGender,
      category: 'voz-desenhada',
      isCustom: true,
      prebuiltVoice: newBaseVoice,
      qualityTier: 'studio',
      language: 'pt-BR',
      sampleRate: 24000,
      defaultStyle: trimmedStyle,
      description:
        newDescription.trim() ||
        'Voz desenhada personalizada criada no estúdio VoxCPM2 e disponível para síntese via API.',
      sampleText: newSampleText.trim() || 'Olá! Este é um teste de voz desenhada no VoxCPM2.',
      useCases: ['Personalizada', 'API sob demanda'],
    };

    onAddCustomVoice(created);
    setNewName('');
    setNewStyle('');
    setNewDescription('');
    setShowDesigner(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Catálogo de Vozes e Vozes Desenhadas</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {voices.length} vozes disponíveis · Padrão da API:{' '}
            <span className="font-mono text-slate-800">feminina-acolhedora</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowDesigner((v) => !v);
            setFormError(null);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showDesigner ? (
            <>
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Fechar criador</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Desenhar Nova Voz</span>
            </>
          )}
        </button>
      </div>

      {/* Custom Voice Designer Panel */}
      {showDesigner && (
        <form
          onSubmit={handleCreateVoice}
          className="border border-slate-200 bg-white rounded-xl p-5 space-y-4"
        >
          <div className="pb-3 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Criar Voz Desenhada (Voice Design)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Defina uma persona vocal própria com timbre base e direção de prosódia para usar no estúdio e na API.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="custom-voice-name" className="block text-xs font-medium text-slate-700">
                Nome da voz
              </label>
              <input
                id="custom-voice-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex.: Atendente Serena"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="custom-voice-base" className="block text-xs font-medium text-slate-700">
                Timbre base
              </label>
              <select
                id="custom-voice-base"
                value={newBaseVoice}
                onChange={(e) => {
                  const next = e.target.value as PrebuiltVoiceName;
                  setNewBaseVoice(next);
                  const found = PREBUILT_VOICES.find((p) => p.id === next);
                  if (found) setNewGender(found.gender);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                {PREBUILT_VOICES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="custom-voice-gender" className="block text-xs font-medium text-slate-700">
                Perfil vocal
              </label>
              <select
                id="custom-voice-gender"
                value={newGender}
                onChange={(e) => setNewGender(e.target.value as VoiceGender)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                <option value="Feminina">Feminina</option>
                <option value="Masculina">Masculina</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="custom-voice-style" className="block text-xs font-medium text-slate-700">
              Direção da voz desenhada (timbre, emoção, cadência e sotaque)
            </label>
            <textarea
              id="custom-voice-style"
              rows={3}
              value={newStyle}
              onChange={(e) => setNewStyle(e.target.value)}
              placeholder="Ex.: Voz feminina calorosa, calma, sorriso leve na fala, dicção clara em português do Brasil, ritmo pausado para onboarding e tutoriais."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="custom-voice-desc" className="block text-xs font-medium text-slate-700">
                Descrição curta (opcional)
              </label>
              <input
                id="custom-voice-desc"
                type="text"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Onde esta voz funciona melhor..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="custom-voice-sample" className="block text-xs font-medium text-slate-700">
                Texto de amostra
              </label>
              <input
                id="custom-voice-sample"
                type="text"
                value={newSampleText}
                onChange={(e) => setNewSampleText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-red-600 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowDesigner(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              Salvar Voz Desenhada
            </button>
          </div>
        </form>
      )}

      {previewError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          <span>{previewError}</span>
          <button
            type="button"
            onClick={onClearPreviewError}
            className="font-medium text-red-700 underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Search + Segmented Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white rounded-xl p-3.5">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="voice-search-input" className="sr-only">
            Buscar vozes por nome ou estilo
          </label>
          <input
            id="voice-search-input"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar voz por nome, identificador ou estilo..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'voz-desenhada', label: 'Vozes Desenhadas' },
                { id: 'estudio', label: 'Estúdio Rápido' },
                { id: 'custom', label: 'Personalizadas' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  categoryFilter === tab.id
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
                { id: 'all', label: 'Todos' },
                { id: 'Feminina', label: 'Feminina' },
                { id: 'Masculina', label: 'Masculina' },
              ] as const
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGenderFilter(g.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  genderFilter === g.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Voices Grid */}
      {filteredVoices.length === 0 ? (
        <div className="border border-slate-200 bg-white rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900">Nenhuma voz encontrada para os filtros atuais</p>
          <p className="text-xs text-slate-500">
            Limpe a busca ou crie uma nova voz desenhada personalizada.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('all');
              setGenderFilter('all');
            }}
            className="mt-2 px-3.5 py-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 border border-slate-200 rounded-lg cursor-pointer"
          >
            Redefinir filtros
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredVoices.map((voice) => {
            const isSelected = voice.id === selectedVoiceId;
            const isPreviewing = previewingVoiceId === voice.id;
            return (
              <article
                key={voice.id}
                className={`border rounded-xl p-5 bg-white flex flex-col justify-between gap-4 transition-colors ${
                  isSelected ? 'border-blue-700 ring-1 ring-blue-700/15' : 'border-slate-200'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{voice.name}</h3>
                      <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                        <span>{voice.subtitle}</span>
                        <span aria-hidden="true">·</span>
                        <span>{voice.gender}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{voice.sampleRate / 1000} kHz WAV</span>
                        {voice.featured && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-blue-700">Padrão da API</span>
                          </>
                        )}
                      </p>
                    </div>

                    {voice.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomVoice(voice.id)}
                        aria-label={`Remover voz personalizada ${voice.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">{voice.description}</p>

                  <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                    <p>
                      <span className="font-medium text-slate-700">ID na API:</span>{' '}
                      <code className="font-mono text-slate-800">{voice.id}</code>
                      <span className="mx-2" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-medium text-slate-700">Base:</span>{' '}
                      <code className="font-mono text-slate-800">{voice.prebuiltVoice}</code>
                    </p>
                    <p className="line-clamp-2">
                      <span className="font-medium text-slate-700">Direção:</span> {voice.defaultStyle}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onPreviewVoice(voice)}
                    disabled={Boolean(previewingVoiceId)}
                    aria-label={`Ouvir amostra de ${voice.name}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 disabled:opacity-60 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isPreviewing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>Gerando amostra...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Ouvir amostra</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectVoiceForStudio(voice)}
                    aria-label={isSelected ? `${voice.name} selecionada no Estúdio` : `Usar ${voice.name} no Estúdio`}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{isSelected ? 'Selecionada no Estúdio' : 'Usar no Estúdio'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
