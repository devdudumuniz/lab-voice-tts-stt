import React, { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Loader2, Play, Terminal } from 'lucide-react';
import {
  buildCodeSnippet,
  type CodeLanguage,
  type OutputFormat,
  type QualityMode,
} from '../lib/ttsConfig';
import { DEFAULT_VOICE_ID, type VoiceProfile } from '../lib/voices';

interface ApiDocsViewProps {
  selectedVoice: VoiceProfile;
  quality: QualityMode;
  format: OutputFormat;
}

type TestEndpointKey = 'voices' | 'health' | 'openapi' | 'speech';

interface TestRunResult {
  status: number;
  ok: boolean;
  latencyMs: number;
  bodyText: string;
  audioDataUrl?: string;
}

const ENDPOINTS = [
  {
    method: 'POST',
    path: '/api/v1/audio/speech',
    summary: 'Sintetizar áudio de alta qualidade (voz única ou diálogo com 2 vozes)',
    details:
      'Retorna WAV 24 kHz mono 16-bit em JSON+base64 (padrão), fluxo binário WAV ou PCM L16 bruto. Usa "feminina-acolhedora" como voz padrão.',
  },
  {
    method: 'GET',
    path: '/api/v1/voices',
    summary: 'Listar catálogo de vozes e timbres base disponíveis',
    details:
      'Retorna identificadores oficiais, estilo padrão de cada voz desenhada, taxa de amostragem e textos de amostra.',
  },
  {
    method: 'POST',
    path: '/api/v1/audio/batch',
    summary: 'Gerar múltiplos segmentos (até 8) com vozes distintas e concatenação WAV',
    details:
      'Combina várias falas com vozes diferentes em um único arquivo WAV contínuo quando concat=true.',
  },
  {
    method: 'GET',
    path: '/api/v1/audio/:id',
    summary: 'Baixar ou transmitir um áudio gerado pelo identificador UUID',
    details: 'Serve o arquivo binário WAV/PCM gerado recentemente com headers Content-Type e Content-Length.',
  },
  {
    method: 'GET',
    path: '/api/v1/openapi.json',
    summary: 'Especificação OpenAPI 3.1 completa',
    details: 'Pronta para importar no Postman, Insomnia, Swagger ou geradores de SDK.',
  },
];

const PARAMS_SPEC = [
  { name: 'text', type: 'string', required: 'Sim', desc: 'Texto ou roteiro de diálogo (até 4.000 caracteres).' },
  {
    name: 'voice',
    type: 'string',
    required: 'Não',
    desc: `ID da voz no catálogo. Padrão: "${DEFAULT_VOICE_ID}" (VoxCPM2, voz desenhada).`,
  },
  {
    name: 'voiceDesign',
    type: 'string',
    required: 'Não',
    desc: 'Descrição livre para desenhar uma voz personalizada sob demanda (até 600 caracteres).',
  },
  {
    name: 'style',
    type: 'string',
    required: 'Não',
    desc: 'Direção complementar de emoção, cadência e entonação (speechMetadata.style).',
  },
  {
    name: 'quality',
    type: '"studio" | "standard"',
    required: 'Não',
    desc: '"studio" prioriza voz desenhada e expressividade; "standard" otimiza baixa latência.',
  },
  {
    name: 'format',
    type: '"base64" | "wav" | "pcm"',
    required: 'Não',
    desc: 'Formato de resposta: JSON com WAV base64 + URL, binário audio/wav ou PCM L16 24 kHz.',
  },
  {
    name: 'mode',
    type: '"single" | "dialogue"',
    required: 'Não',
    desc: 'Alterna entre locutor único e diálogo de 2 locutores (requer array "speakers" com 2 itens).',
  },
];

export function ApiDocsView({ selectedVoice, quality, format }: ApiDocsViewProps) {
  const [codeLang, setCodeLang] = useState<CodeLanguage>('curl');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedBase, setCopiedBase] = useState(false);

  // Live API Tester state
  const [endpointKey, setEndpointKey] = useState<TestEndpointKey>('voices');
  const [speechBody, setSpeechBody] = useState(() =>
    JSON.stringify(
      {
        text: 'Olá! Este áudio foi gerado diretamente pelo endpoint REST do VoxCPM2 com a voz Feminina Acolhedora.',
        voice: DEFAULT_VOICE_ID,
        quality: 'studio',
        format: 'base64',
      },
      null,
      2
    )
  );
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestRunResult | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const snippet = useMemo(
    () =>
      buildCodeSnippet(codeLang, origin, {
        text: selectedVoice.sampleText,
        voice: selectedVoice.id,
        voiceDesign: selectedVoice.isCustom ? selectedVoice.defaultStyle : undefined,
        quality,
        format,
      }),
    [codeLang, origin, selectedVoice, quality, format]
  );

  const copyText = async (val: string, onDone: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(val);
      onDone(true);
      window.setTimeout(() => onDone(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleRunTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    const started = performance.now();

    try {
      let response: Response;
      if (endpointKey === 'voices') {
        response = await fetch('/api/v1/voices');
      } else if (endpointKey === 'health') {
        response = await fetch('/api/v1/health');
      } else if (endpointKey === 'openapi') {
        response = await fetch('/api/v1/openapi.json');
      } else {
        response = await fetch('/api/v1/audio/speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: speechBody,
        });
      }

      const latencyMs = Math.round(performance.now() - started);
      const contentType = response.headers.get('content-type') || '';

      if (contentType.includes('application/json')) {
        const json = await response.json();
        let audioDataUrl: string | undefined;
        const displayObj = { ...json };
        if (typeof displayObj.audioBase64 === 'string') {
          audioDataUrl = `data:audio/wav;base64,${displayObj.audioBase64}`;
          displayObj.audioBase64 = `${displayObj.audioBase64.slice(0, 64)}... (${displayObj.audioBase64.length} chars base64)`;
        }
        setTestResult({
          status: response.status,
          ok: response.ok,
          latencyMs,
          bodyText: JSON.stringify(displayObj, null, 2),
          audioDataUrl,
        });
      } else {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        setTestResult({
          status: response.status,
          ok: response.ok,
          latencyMs,
          bodyText: `Resposta binária recebida: ${contentType || 'application/octet-stream'} (${blob.size} bytes)`,
          audioDataUrl: contentType.includes('audio/wav') ? url : undefined,
        });
      }
    } catch (err) {
      setTestResult({
        status: 0,
        ok: false,
        latencyMs: Math.round(performance.now() - started),
        bodyText: err instanceof Error ? err.message : 'Erro de rede ao consultar o servidor.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Base URL & OpenAPI Strip */}
      <div className="border border-slate-200 bg-white rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-slate-900">Referência da API REST VoxCPM2</h2>
          <p className="text-xs text-slate-500 mt-1">
            Base URL ativa:{' '}
            <code className="font-mono text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded">
              {origin}/api/v1
            </code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => copyText(`${origin}/api/v1`, setCopiedBase)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {copiedBase ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span>Base URL copiada</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copiar Base URL</span>
              </>
            )}
          </button>

          <a
            href="/api/v1/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Abrir OpenAPI 3.1</span>
          </a>
        </div>
      </div>

      {/* Interactive Endpoint Tester + Code Examples */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Live Endpoint Tester */}
        <section className="xl:col-span-6 border border-slate-200 bg-white rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Testador de Endpoints ao Vivo</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Execute chamadas reais diretamente contra o servidor Express desta aplicação.
              </p>
            </div>
            <Terminal className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="tester-endpoint-select" className="sr-only">
              Selecionar endpoint para testar
            </label>
            <select
              id="tester-endpoint-select"
              value={endpointKey}
              onChange={(e) => {
                setEndpointKey(e.target.value as TestEndpointKey);
                setTestResult(null);
              }}
              className="flex-1 min-w-[200px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-700 focus:outline-none"
            >
              <option value="voices">GET /api/v1/voices</option>
              <option value="health">GET /api/v1/health</option>
              <option value="openapi">GET /api/v1/openapi.json</option>
              <option value="speech">POST /api/v1/audio/speech</option>
            </select>

            <button
              type="button"
              onClick={handleRunTest}
              disabled={isTesting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isTesting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Enviando...</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Enviar Requisição</span>
                </>
              )}
            </button>
          </div>

          {endpointKey === 'speech' && (
            <div className="space-y-1.5">
              <label htmlFor="tester-json-body" className="block text-xs font-medium text-slate-700">
                Corpo JSON da requisição
              </label>
              <textarea
                id="tester-json-body"
                rows={7}
                value={speechBody}
                onChange={(e) => setSpeechBody(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none"
              />
            </div>
          )}

          {testResult ? (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className={testResult.ok ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                  HTTP {testResult.status} {testResult.ok ? 'OK' : 'Erro'}
                </span>
                <span className="text-slate-500">{testResult.latencyMs} ms</span>
              </div>

              {testResult.audioDataUrl && (
                <audio controls src={testResult.audioDataUrl} className="w-full h-10" />
              )}

              <pre className="max-h-72 overflow-auto rounded-lg bg-slate-900 text-slate-100 p-3.5 text-xs font-mono leading-relaxed">
                {testResult.bodyText}
              </pre>
            </div>
          ) : (
            <div className="rounded-lg bg-slate-50 border border-slate-100 p-4 text-xs text-slate-500">
              Clique em <strong>Enviar Requisição</strong> para inspecionar o retorno JSON real da API.
            </div>
          )}
        </section>

        {/* Synced Code Examples */}
        <section className="xl:col-span-6 border border-slate-200 bg-white rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Exemplos de Integração</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sincronizado com a voz selecionada: <code className="font-mono text-slate-800">{selectedVoice.id}</code>
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'curl', label: 'cURL' },
                  { id: 'typescript', label: 'TypeScript' },
                  { id: 'python', label: 'Python' },
                ] as const
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setCodeLang(lang.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    codeLang === lang.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg bg-slate-900 text-slate-100 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800">
              <span className="text-xs font-mono text-slate-400">
                {codeLang === 'curl' ? 'Shell / cURL' : codeLang === 'typescript' ? 'TypeScript / Fetch' : 'Python / Requests'}
              </span>
              <button
                type="button"
                onClick={() => copyText(snippet, setCopiedCode)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto whitespace-pre">
              {snippet}
            </pre>
          </div>
        </section>
      </div>

      {/* Endpoints Directory */}
      <section className="border border-slate-200 bg-white rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Rotas Disponíveis</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {ENDPOINTS.map((ep) => (
            <div key={ep.path} className="px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-baseline">
              <div className="md:col-span-4 flex items-center gap-2.5 font-mono text-xs">
                <span
                  className={`font-semibold w-10 shrink-0 ${
                    ep.method === 'POST' ? 'text-blue-700' : 'text-emerald-700'
                  }`}
                >
                  {ep.method}
                </span>
                <span className="text-slate-900 font-medium">{ep.path}</span>
              </div>
              <div className="md:col-span-8">
                <p className="text-sm font-medium text-slate-900">{ep.summary}</p>
                <p className="text-xs text-slate-500 mt-0.5">{ep.details}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Parameter Reference Table */}
      <section className="border border-slate-200 bg-white rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Parâmetros de POST /api/v1/audio/speech</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5">Parâmetro</th>
                <th className="py-2.5 px-4">Tipo</th>
                <th className="py-2.5 px-4">Obrigatório</th>
                <th className="py-2.5 px-5">Descrição</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {PARAMS_SPEC.map((param) => (
                <tr key={param.name} className="hover:bg-slate-50/60">
                  <td className="py-3 px-5 font-mono font-medium text-slate-900 whitespace-nowrap">
                    {param.name}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{param.type}</td>
                  <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{param.required}</td>
                  <td className="py-3 px-5 text-slate-600 leading-relaxed">{param.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
