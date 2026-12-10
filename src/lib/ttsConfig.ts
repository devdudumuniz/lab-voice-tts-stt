import {
  BUILTIN_VOICES,
  DEFAULT_VOICE_ID,
  PREBUILT_VOICES,
  type PrebuiltVoiceName,
  type VoiceProfile,
  findVoiceById,
} from './voices.ts';

export const MAX_TEXT_LENGTH = 4000;
export const MAX_STYLE_LENGTH = 600;
export const MAX_BATCH_ITEMS = 8;

export type OutputFormat = 'wav' | 'base64' | 'pcm';
export type QualityMode = 'studio' | 'standard';
export type PacePreset = 'calmo' | 'natural' | 'dinamico';
export type ExpressivenessPreset = 'suave' | 'equilibrada' | 'expressiva';

export interface DialogueTurn {
  speaker: string;
  text: string;
}

export interface SpeechSpeakerInput {
  speaker: string;
  voice?: string;
  baseVoice?: PrebuiltVoiceName;
  style?: string;
}

export interface SpeechRequestPayload {
  text?: string;
  voice?: string;
  voiceDesign?: string;
  baseVoice?: PrebuiltVoiceName;
  style?: string;
  quality?: QualityMode;
  format?: OutputFormat;
  pace?: PacePreset;
  expressiveness?: ExpressivenessPreset;
  mode?: 'single' | 'dialogue';
  speakers?: SpeechSpeakerInput[];
}

export interface ValidatedSingleSpeech {
  mode: 'single';
  text: string;
  voiceId: string;
  voiceName: string;
  prebuiltVoice: PrebuiltVoiceName;
  model: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
  style: string;
  format: OutputFormat;
  quality: QualityMode;
}

export interface ValidatedDialogueSpeech {
  mode: 'dialogue';
  turns: DialogueTurn[];
  speakers: [
    { speaker: string; voiceId: string; voiceName: string; prebuiltVoice: PrebuiltVoiceName; style: string },
    { speaker: string; voiceId: string; voiceName: string; prebuiltVoice: PrebuiltVoiceName; style: string },
  ];
  model: 'gemini-3.8-flash-tts';
  format: OutputFormat;
  quality: 'studio';
}

export type ValidatedSpeechRequest = ValidatedSingleSpeech | ValidatedDialogueSpeech;

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; field?: string };

const VALID_FORMATS = new Set<OutputFormat>(['wav', 'base64', 'pcm']);
const VALID_QUALITIES = new Set<QualityMode>(['studio', 'standard']);
const VALID_PREBUILT = new Set<PrebuiltVoiceName>(PREBUILT_VOICES.map((v) => v.id));

export function buildStyleDirection(
  baseStyle: string,
  customStyle?: string,
  pace: PacePreset = 'natural',
  expressiveness: ExpressivenessPreset = 'equilibrada'
): string {
  const parts: string[] = [];
  const trimmedBase = baseStyle.trim();
  const trimmedCustom = (customStyle ?? '').trim();

  if (trimmedCustom) {
    parts.push(trimmedCustom);
  } else if (trimmedBase) {
    parts.push(trimmedBase);
  }

  if (pace === 'calmo') {
    parts.push('Ritmo calmo, pausado e respirado.');
  } else if (pace === 'dinamico') {
    parts.push('Ritmo fluido, ágil e envolvente.');
  }

  if (expressiveness === 'suave') {
    parts.push('Entonação suave e contida.');
  } else if (expressiveness === 'expressiva') {
    parts.push('Entonação expressiva, rica em nuances emocionais.');
  }

  return parts.join(' ').slice(0, MAX_STYLE_LENGTH);
}

export function parseDialogueScript(
  script: string,
  speakerA: string,
  speakerB: string
): DialogueTurn[] {
  const cleanA = speakerA.trim() || 'Ana';
  const cleanB = speakerB.trim() || 'Lucas';
  const lines = script
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const turns: DialogueTurn[] = [];
  const speakerLookup = new Map<string, string>([
    [cleanA.toLowerCase(), cleanA],
    [cleanB.toLowerCase(), cleanB],
  ]);

  lines.forEach((line, index) => {
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0 && colonIdx <= 32) {
      const candidate = line.slice(0, colonIdx).trim();
      const matched = speakerLookup.get(candidate.toLowerCase());
      const content = line.slice(colonIdx + 1).trim();
      if (matched && content) {
        turns.push({ speaker: matched, text: content });
        return;
      }
    }
    const fallbackSpeaker = index % 2 === 0 ? cleanA : cleanB;
    turns.push({ speaker: fallbackSpeaker, text: line });
  });

  return turns;
}

export function validateSpeechRequest(
  raw: unknown,
  customVoices: VoiceProfile[] = []
): ValidationResult<ValidatedSpeechRequest> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'O corpo da requisição deve ser um objeto JSON válido.' };
  }

  const input = raw as SpeechRequestPayload;
  const format: OutputFormat = input.format ?? 'base64';
  if (!VALID_FORMATS.has(format)) {
    return {
      ok: false,
      field: 'format',
      error: 'Formato inválido. Utilize "wav", "base64" ou "pcm".',
    };
  }

  const quality: QualityMode = input.quality ?? 'studio';
  if (!VALID_QUALITIES.has(quality)) {
    return {
      ok: false,
      field: 'quality',
      error: 'Qualidade inválida. Utilize "studio" ou "standard".',
    };
  }

  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (!text) {
    return {
      ok: false,
      field: 'text',
      error: 'Informe o texto que deseja converter em áudio.',
    };
  }

  if (text.length > MAX_TEXT_LENGTH) {
    return {
      ok: false,
      field: 'text',
      error: `O texto excede o limite de ${MAX_TEXT_LENGTH} caracteres.`,
    };
  }

  const mode = input.mode === 'dialogue' ? 'dialogue' : 'single';

  if (mode === 'dialogue') {
    const rawSpeakers = Array.isArray(input.speakers) ? input.speakers : [];
    if (rawSpeakers.length !== 2) {
      return {
        ok: false,
        field: 'speakers',
        error: 'O modo diálogo requer exatamente 2 participantes configurados.',
      };
    }

    const resolvedSpeakers = rawSpeakers.map((sp, idx) => {
      const fallbackVoiceId = idx === 0 ? DEFAULT_VOICE_ID : 'apresentador-dinamico';
      const voiceProfile = findVoiceById(sp.voice || fallbackVoiceId, customVoices) ?? BUILTIN_VOICES[0];
      const prebuiltVoice =
        sp.baseVoice && VALID_PREBUILT.has(sp.baseVoice) ? sp.baseVoice : voiceProfile.prebuiltVoice;
      const speakerLabel =
        typeof sp.speaker === 'string' && sp.speaker.trim()
          ? sp.speaker.trim().slice(0, 32)
          : idx === 0
            ? 'Ana'
            : 'Lucas';
      const style = buildStyleDirection(voiceProfile.defaultStyle, sp.style);
      return {
        speaker: speakerLabel,
        voiceId: voiceProfile.id,
        voiceName: voiceProfile.name,
        prebuiltVoice,
        style,
      };
    });

    if (resolvedSpeakers[0].speaker.toLowerCase() === resolvedSpeakers[1].speaker.toLowerCase()) {
      return {
        ok: false,
        field: 'speakers',
        error: 'Os dois participantes do diálogo devem ter nomes diferentes.',
      };
    }

    const turns = parseDialogueScript(text, resolvedSpeakers[0].speaker, resolvedSpeakers[1].speaker);
    if (turns.length === 0) {
      return {
        ok: false,
        field: 'text',
        error: 'Adicione ao menos uma fala válida no roteiro de diálogo.',
      };
    }

    return {
      ok: true,
      data: {
        mode: 'dialogue',
        turns,
        speakers: [resolvedSpeakers[0], resolvedSpeakers[1]],
        model: 'gemini-3.8-flash-tts',
        format,
        quality: 'studio',
      },
    };
  }

  const customVoiceDesign = typeof input.voiceDesign === 'string' ? input.voiceDesign.trim() : '';
  const customStyle = typeof input.style === 'string' ? input.style.trim() : '';

  if (customVoiceDesign.length > MAX_STYLE_LENGTH || customStyle.length > MAX_STYLE_LENGTH) {
    return {
      ok: false,
      field: 'style',
      error: `A direção vocal deve ter no máximo ${MAX_STYLE_LENGTH} caracteres.`,
    };
  }

  const requestedVoiceId = typeof input.voice === 'string' && input.voice.trim()
    ? input.voice.trim()
    : DEFAULT_VOICE_ID;

  const matchedVoice = findVoiceById(requestedVoiceId, customVoices);

  if (!matchedVoice && !customVoiceDesign) {
    return {
      ok: false,
      field: 'voice',
      error: `Voz "${requestedVoiceId}" não encontrada. Consulte GET /api/v1/voices ou informe "voiceDesign".`,
    };
  }

  const prebuiltVoice: PrebuiltVoiceName =
    input.baseVoice && VALID_PREBUILT.has(input.baseVoice)
      ? input.baseVoice
      : matchedVoice?.prebuiltVoice ?? 'Kore';

  const voiceId = matchedVoice?.id ?? requestedVoiceId;
  const voiceName = matchedVoice?.name ?? 'Voz Desenhada Personalizada';
  const baseStyle = customVoiceDesign || matchedVoice?.defaultStyle || '';
  const style = buildStyleDirection(baseStyle, customStyle, input.pace, input.expressiveness);

  const usesVoiceDesign =
    quality === 'studio' ||
    Boolean(customVoiceDesign) ||
    matchedVoice?.category === 'voz-desenhada';

  const model = usesVoiceDesign ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';

  return {
    ok: true,
    data: {
      mode: 'single',
      text,
      voiceId,
      voiceName,
      prebuiltVoice,
      model,
      style,
      format,
      quality,
    },
  };
}

export type CodeLanguage = 'curl' | 'typescript' | 'python';

export function buildCodeSnippet(
  lang: CodeLanguage,
  baseUrl: string,
  payload: {
    text: string;
    voice: string;
    voiceDesign?: string;
    style?: string;
    quality: QualityMode;
    format: OutputFormat;
  }
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const endpoint = `${cleanBase}/api/v1/audio/speech`;
  const bodyObj: Record<string, string> = {
    text: payload.text || 'Olá! Bem-vindo ao VoxCPM2.',
    voice: payload.voice || DEFAULT_VOICE_ID,
    quality: payload.quality,
    format: payload.format,
  };
  if (payload.voiceDesign?.trim()) {
    bodyObj.voiceDesign = payload.voiceDesign.trim();
  }
  if (payload.style?.trim()) {
    bodyObj.style = payload.style.trim();
  }

  const jsonPretty = JSON.stringify(bodyObj, null, 2);

  if (lang === 'curl') {
    const escapedSingle = jsonPretty.replace(/'/g, `'\\''`);
    if (payload.format === 'wav' || payload.format === 'pcm') {
      const ext = payload.format === 'wav' ? 'wav' : 'pcm';
      return `curl -X POST "${endpoint}" \\
  -H "Content-Type: application/json" \\
  -d '${escapedSingle}' \\
  --output voxcpm2-audio.${ext}`;
    }
    return `curl -X POST "${endpoint}" \\
  -H "Content-Type: application/json" \\
  -d '${escapedSingle}'`;
  }

  if (lang === 'typescript') {
    if (payload.format === 'wav' || payload.format === 'pcm') {
      const ext = payload.format === 'wav' ? 'wav' : 'pcm';
      return `const response = await fetch("${endpoint}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(${jsonPretty}),
});

if (!response.ok) {
  throw new Error(await response.text());
}

const audioBuffer = await response.arrayBuffer();
// Salve em arquivo (voxcpm2-audio.${ext}) ou crie um Blob para reprodução`;
    }
    return `const response = await fetch("${endpoint}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(${jsonPretty}),
});

const result = await response.json();
console.log(result.audioUrl, result.durationSeconds);`;
  }

  const pyPayload = JSON.stringify(bodyObj, null, 4);
  if (payload.format === 'wav' || payload.format === 'pcm') {
    const ext = payload.format === 'wav' ? 'wav' : 'pcm';
    return `import requests

response = requests.post(
    "${endpoint}",
    json=${pyPayload},
    timeout=60,
)
response.raise_for_status()

with open("voxcpm2-audio.${ext}", "wb") as f:
    f.write(response.content)`;
  }

  return `import requests

response = requests.post(
    "${endpoint}",
    json=${pyPayload},
    timeout=60,
)
response.raise_for_status()
data = response.json()
print(data["audioUrl"], data["durationSeconds"])`;
}
