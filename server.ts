import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  concatenateWavBuffers,
  extractWaveformPeaks,
  parseWavMetadata,
} from './src/lib/audioUtils.ts';
import {
  MAX_BATCH_ITEMS,
  validateSpeechRequest,
  type SpeechRequestPayload,
} from './src/lib/ttsConfig.ts';
import { BUILTIN_VOICES, DEFAULT_VOICE_ID, PREBUILT_VOICES } from './src/lib/voices.ts';
import { getAudioClip, listRecentClipsMeta, saveAudioClip } from './server/audioStore.ts';
import { synthesizeSpeech, TtsServiceError } from './server/geminiTts.ts';
import { buildOpenApiSpec } from './server/openapi.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getRequestOrigin(req: Request): string {
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/v1/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'VoxCPM2 Audio API',
      defaultVoice: DEFAULT_VOICE_ID,
      sampleRate: 24000,
      formats: ['wav', 'base64', 'pcm'],
      voicesCount: BUILTIN_VOICES.length,
    });
  });

  app.get('/api/v1/voices', (_req: Request, res: Response) => {
    res.json({
      defaultVoice: DEFAULT_VOICE_ID,
      total: BUILTIN_VOICES.length,
      voices: BUILTIN_VOICES,
      baseTimbres: PREBUILT_VOICES,
    });
  });

  app.get('/api/v1/openapi.json', (req: Request, res: Response) => {
    res.json(buildOpenApiSpec(getRequestOrigin(req)));
  });

  app.get('/api/v1/audio', (_req: Request, res: Response) => {
    res.json({
      clips: listRecentClipsMeta(),
    });
  });

  app.get('/api/v1/audio/:id', (req: Request, res: Response) => {
    const id = String(req.params.id ?? '');
    const clip = getAudioClip(id);
    if (!clip) {
      res.status(404).json({
        error: 'Áudio não encontrado ou expirado do cache em memória.',
        code: 'AUDIO_NOT_FOUND',
      });
      return;
    }

    res.setHeader('Content-Type', clip.mimeType);
    res.setHeader('Content-Length', String(clip.buffer.byteLength));
    res.setHeader(
      'Content-Disposition',
      `inline; filename="voxcpm2-${clip.voiceId}-${clip.id.slice(0, 8)}.${clip.extension}"`
    );
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(Buffer.from(clip.buffer));
  });

  app.post('/api/v1/audio/speech', async (req: Request, res: Response) => {
    const validated = validateSpeechRequest(req.body);
    if (!validated.ok) {
      res.status(400).json({
        error: validated.error,
        field: validated.field,
        code: 'INVALID_REQUEST',
      });
      return;
    }

    try {
      const result = await synthesizeSpeech(validated.data);
      const isPcm = validated.data.format === 'pcm';
      const outputBuffer = isPcm ? result.pcmBytes : result.wavBytes;
      const mimeType = isPcm ? 'audio/L16;rate=24000;channels=1' : 'audio/wav';
      const extension: 'wav' | 'pcm' = isPcm ? 'pcm' : 'wav';
      const voiceId =
        validated.data.mode === 'dialogue'
          ? `${validated.data.speakers[0].voiceId}+${validated.data.speakers[1].voiceId}`
          : validated.data.voiceId;
      const voiceName =
        validated.data.mode === 'dialogue'
          ? `${validated.data.speakers[0].speaker} & ${validated.data.speakers[1].speaker}`
          : validated.data.voiceName;

      const stored = saveAudioClip({
        buffer: outputBuffer,
        mimeType,
        extension,
        voiceId,
        voiceName,
        durationSeconds: result.metadata.durationSeconds,
        sampleRate: result.metadata.sampleRate,
        channels: result.metadata.channels,
        bitsPerSample: result.metadata.bitsPerSample,
      });

      const audioUrl = `${getRequestOrigin(req)}/api/v1/audio/${stored.id}`;

      if (validated.data.format === 'wav' || validated.data.format === 'pcm') {
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Content-Length', String(outputBuffer.byteLength));
        res.setHeader('X-VoxCPM2-Audio-Id', stored.id);
        res.setHeader('X-VoxCPM2-Voice', voiceId);
        res.setHeader('X-VoxCPM2-Duration', String(result.metadata.durationSeconds));
        res.setHeader('X-VoxCPM2-Latency-Ms', String(result.latencyMs));
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="voxcpm2-${voiceId}-${stored.id.slice(0, 8)}.${extension}"`
        );
        res.send(Buffer.from(outputBuffer));
        return;
      }

      res.json({
        id: stored.id,
        mode: validated.data.mode,
        voice: voiceId,
        voiceName,
        quality: validated.data.quality,
        format: 'wav',
        mimeType: 'audio/wav',
        sampleRate: result.metadata.sampleRate,
        channels: result.metadata.channels,
        bitsPerSample: result.metadata.bitsPerSample,
        durationSeconds: result.metadata.durationSeconds,
        byteSize: result.wavBytes.byteLength,
        latencyMs: result.latencyMs,
        createdAt: stored.createdAt,
        audioUrl,
        audioBase64: Buffer.from(result.wavBytes).toString('base64'),
        waveform: result.peaks,
      });
    } catch (err) {
      const apiErr =
        err instanceof TtsServiceError
          ? err
          : new TtsServiceError('Erro interno ao processar a síntese de áudio.', 500, 'INTERNAL_ERROR');
      res.status(apiErr.statusCode).json({
        error: apiErr.message,
        code: apiErr.code,
      });
    }
  });

  app.post('/api/v1/audio/batch', async (req: Request, res: Response) => {
    const body = req.body as { items?: SpeechRequestPayload[]; concat?: boolean };
    if (!body || !Array.isArray(body.items) || body.items.length === 0) {
      res.status(400).json({
        error: 'Envie uma lista "items" com 1 a 8 trechos para síntese em lote.',
        code: 'INVALID_BATCH',
      });
      return;
    }

    if (body.items.length > MAX_BATCH_ITEMS) {
      res.status(400).json({
        error: `O limite máximo por requisição em lote é de ${MAX_BATCH_ITEMS} segmentos.`,
        code: 'BATCH_LIMIT_EXCEEDED',
      });
      return;
    }

    const validatedItems = [];
    for (let i = 0; i < body.items.length; i++) {
      const check = validateSpeechRequest({ ...body.items[i], format: 'base64' });
      if (!check.ok) {
        res.status(400).json({
          error: `Segmento ${i + 1}: ${check.error}`,
          index: i,
          code: 'INVALID_BATCH_ITEM',
        });
        return;
      }
      validatedItems.push(check.data);
    }

    try {
      const startedAt = Date.now();
      const wavBuffers: Uint8Array[] = [];
      const segments: Array<{
        index: number;
        voice: string;
        voiceName: string;
        durationSeconds: number;
        byteSize: number;
      }> = [];

      for (let i = 0; i < validatedItems.length; i++) {
        const item = validatedItems[i];
        const output = await synthesizeSpeech(item);
        wavBuffers.push(output.wavBytes);
        segments.push({
          index: i,
          voice: item.mode === 'dialogue' ? `${item.speakers[0].voiceId}+${item.speakers[1].voiceId}` : item.voiceId,
          voiceName: item.mode === 'dialogue' ? `${item.speakers[0].speaker} & ${item.speakers[1].speaker}` : item.voiceName,
          durationSeconds: output.metadata.durationSeconds,
          byteSize: output.wavBytes.byteLength,
        });
      }

      const shouldConcat = body.concat !== false;
      const combinedWav = shouldConcat ? concatenateWavBuffers(wavBuffers) : wavBuffers[0];
      const combinedMeta = parseWavMetadata(combinedWav);
      const stored = saveAudioClip({
        buffer: combinedWav,
        mimeType: 'audio/wav',
        extension: 'wav',
        voiceId: 'batch-multivoz',
        voiceName: `Lote (${segments.length} segmentos)`,
        durationSeconds: combinedMeta.durationSeconds,
        sampleRate: combinedMeta.sampleRate,
        channels: combinedMeta.channels,
        bitsPerSample: combinedMeta.bitsPerSample,
      });

      res.json({
        id: stored.id,
        concatenated: shouldConcat,
        segmentsCount: segments.length,
        segments,
        sampleRate: combinedMeta.sampleRate,
        durationSeconds: combinedMeta.durationSeconds,
        byteSize: combinedWav.byteLength,
        latencyMs: Date.now() - startedAt,
        createdAt: stored.createdAt,
        audioUrl: `${getRequestOrigin(req)}/api/v1/audio/${stored.id}`,
        audioBase64: Buffer.from(combinedWav).toString('base64'),
        waveform: extractWaveformPeaks(combinedWav, 64),
      });
    } catch (err) {
      const apiErr =
        err instanceof TtsServiceError
          ? err
          : new TtsServiceError('Erro interno ao processar o lote de áudio.', 500, 'INTERNAL_ERROR');
      res.status(apiErr.statusCode).json({
        error: apiErr.message,
        code: apiErr.code,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VoxCPM2 Audio API server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VoxCPM2 Audio API server:', err);
  process.exit(1);
});
