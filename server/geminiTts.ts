import { GoogleGenAI } from '@google/genai';
import {
  buildWavFromPcm,
  extractWaveformPeaks,
  isWavBuffer,
  parseWavMetadata,
  stripWavHeaderToPcm,
  type WavMetadata,
} from '../src/lib/audioUtils.ts';
import type { ValidatedSpeechRequest } from '../src/lib/ttsConfig.ts';

let cachedTtsAi: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!cachedTtsAi || cachedApiKey !== apiKey) {
    // speechMetadata and speechConfig require v1beta on @google/genai >= 3.0.0.
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedTtsAi;
}

export interface SynthesisOutput {
  wavBytes: Uint8Array;
  pcmBytes: Uint8Array;
  metadata: WavMetadata;
  peaks: number[];
  modelUsed: string;
  latencyMs: number;
}

export class TtsServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 500, code = 'SYNTHESIS_ERROR') {
    super(message);
    this.name = 'TtsServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function classifyError(err: unknown): TtsServiceError {
  if (err instanceof TtsServiceError) {
    return err;
  }

  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (!process.env.GEMINI_API_KEY || lower.includes('api_key') || lower.includes('api key')) {
    return new TtsServiceError(
      'Chave da API não configurada ou inválida. Verifique a chave em Settings > Secrets.',
      400,
      'API_KEY_INVALID'
    );
  }
  if (lower.includes('permission_denied') || lower.includes('403')) {
    return new TtsServiceError(
      'Permissão negada ao sintetizar áudio. Verifique sua chave em Settings > Secrets.',
      403,
      'PERMISSION_DENIED'
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return new TtsServiceError(
      'Limite de requisições atingido temporariamente. Aguarde alguns instantes e tente novamente.',
      429,
      'RESOURCE_EXHAUSTED'
    );
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return new TtsServiceError(
      'O modelo de síntese solicitado não está disponível no momento.',
      404,
      'MODEL_NOT_FOUND'
    );
  }

  return new TtsServiceError(
    `Falha ao gerar áudio: ${rawMessage.slice(0, 240)}`,
    502,
    'UPSTREAM_TTS_ERROR'
  );
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const isTransient = msg.includes('503') || msg.includes('unavailable') || msg.includes('timeout');
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastError;
}

export async function synthesizeSpeech(req: ValidatedSpeechRequest): Promise<SynthesisOutput> {
  if (!process.env.GEMINI_API_KEY) {
    throw new TtsServiceError(
      'Chave da API de síntese não configurada no servidor. Configure GEMINI_API_KEY em Settings > Secrets.',
      503,
      'API_KEY_MISSING'
    );
  }

  const startedAt = Date.now();
  const ttsAi = getTtsClient();

  try {
    const response = await withRetry(async () => {
      if (req.mode === 'dialogue') {
        const speakerStyleMap = new Map(req.speakers.map((s) => [s.speaker, s.style]));
        const parts = req.turns.map((turn) => ({
          text: `${turn.speaker}: ${turn.text}`,
          speechMetadata: {
            speaker: turn.speaker,
            style: speakerStyleMap.get(turn.speaker) || '',
          },
        }));

        return ttsAi.models.generateContent({
          model: req.model,
          contents: [{ role: 'user', parts }],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: req.speakers.map((sp) => ({
                  speaker: sp.speaker,
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: sp.prebuiltVoice },
                  },
                })),
              },
            },
          },
        });
      }

      return ttsAi.models.generateContent({
        model: req.model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: req.text,
                speechMetadata: req.style ? { style: req.style } : undefined,
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: req.prebuiltVoice },
            },
          },
        },
      });
    });

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    const audioPart = parts.find((p) => p.inlineData?.data);
    const base64Audio = audioPart?.inlineData?.data;

    if (!base64Audio) {
      throw new TtsServiceError(
        'O motor de síntese não retornou dados de áudio para o texto enviado. Tente ajustar o texto ou a direção vocal.',
        502,
        'EMPTY_AUDIO_RESPONSE'
      );
    }

    const rawBytes = new Uint8Array(Buffer.from(base64Audio, 'base64'));
    // Unary Gemini 3.8 TTS returns a complete RIFF/WAVE 24kHz mono 16-bit file.
    // Guard against any raw PCM fallback safely without double-wrapping a WAV header.
    const wavBytes = isWavBuffer(rawBytes) ? rawBytes : buildWavFromPcm(rawBytes);
    const pcmBytes = stripWavHeaderToPcm(wavBytes);
    const metadata = parseWavMetadata(wavBytes);
    const peaks = extractWaveformPeaks(wavBytes, 64);

    return {
      wavBytes,
      pcmBytes,
      metadata,
      peaks,
      modelUsed: req.model,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    throw classifyError(err);
  }
}
