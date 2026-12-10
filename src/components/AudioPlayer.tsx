import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Pause, Play, Volume2 } from 'lucide-react';
import { formatByteSize, formatDuration } from '../lib/audioUtils';
import type { AudioClipItem } from '../types/studio';

interface AudioPlayerProps {
  clip: AudioClipItem | null;
  isLoading: boolean;
  onAudioError?: (msg: string) => void;
}

const SPEED_OPTIONS = [0.85, 1.0, 1.15, 1.25] as const;

export function AudioPlayer({ clip, isLoading, onAudioError }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(clip?.durationSeconds ?? 0);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const audioSrc = clip?.blobUrl || clip?.audioUrl || '';

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(clip?.durationSeconds ?? 0);
  }, [clip?.id, clip?.durationSeconds]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.playbackRate = playbackRate;
    }
  }, [playbackRate, clip?.id]);

  // Draw crisp acoustic waveform on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(240, Math.floor(rect.width));
    const height = Math.max(56, Math.floor(rect.height));

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const peaks =
      clip?.waveform && clip.waveform.length > 0
        ? clip.waveform
        : Array.from({ length: 64 }, (_, i) => 0.14 + Math.sin(i * 0.45) * 0.06);

    const barCount = peaks.length;
    const gap = 3;
    const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);
    const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
    const centerY = height / 2;

    peaks.forEach((amp, i) => {
      const x = i * (barWidth + gap);
      const barRatio = i / barCount;
      const barH = Math.max(4, amp * (height - 12));
      const y = centerY - barH / 2;

      if (!clip) {
        ctx.fillStyle = '#e2e8f0';
      } else if (barRatio <= progress) {
        ctx.fillStyle = '#1d4ed8';
      } else {
        ctx.fillStyle = '#cbd5e1';
      }

      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barH, Math.min(2, barWidth / 2));
      ctx.fill();
    });
  }, [clip, currentTime, duration]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !audioSrc) return;
    try {
      if (isPlaying) {
        audio.pause();
      } else {
        await audio.play();
      }
    } catch {
      onAudioError?.('Não foi possível iniciar a reprodução neste navegador. Tente baixar o arquivo WAV.');
    }
  };

  const handleWaveformClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const audio = audioRef.current;
    const canvas = canvasRef.current;
    if (!audio || !canvas || !clip || duration <= 0) return;

    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = ratio * duration;
    audio.currentTime = targetTime;
    setCurrentTime(targetTime);
  };

  const handleCopyUrl = async () => {
    if (!clip?.audioUrl) return;
    try {
      await navigator.clipboard.writeText(clip.audioUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Clipboard fallback ignored quietly
    }
  };

  if (isLoading) {
    return (
      <section
        aria-label="Reprodutor de áudio"
        className="border border-slate-200 bg-white rounded-xl p-5"
      >
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="space-y-1.5">
            <div className="h-4 w-44 bg-slate-200 rounded animate-pulse" />
            <div className="h-3 w-64 bg-slate-100 rounded animate-pulse" />
          </div>
          <span className="text-xs font-medium text-blue-700 font-mono">Sintetizando áudio WAV...</span>
        </div>
        <div className="h-16 w-full bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center">
          <p className="text-xs text-slate-500">Processando prosódia e alta definição de 24 kHz no servidor...</p>
        </div>
      </section>
    );
  }

  if (!clip) {
    return (
      <section
        aria-label="Reprodutor de áudio"
        className="border border-slate-200 bg-white rounded-xl p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Monitor de Saída de Áudio</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Nenhum áudio sintetizado nesta sessão ainda · WAV 24 kHz mono 16-bit
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">0:00 / 0:00</span>
        </div>
        <canvas
          ref={canvasRef}
          aria-label="Forma de onda aguardando síntese"
          className="w-full h-14 block rounded-lg bg-slate-50/80 border border-slate-100"
        />
      </section>
    );
  }

  return (
    <section
      aria-label="Reprodutor de áudio"
      className="border border-slate-200 bg-white rounded-xl p-5"
    >
      <audio
        ref={audioRef}
        src={audioSrc}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(duration);
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onError={() => onAudioError?.('O áudio expirou do cache ou não pôde ser carregado.')}
      />

      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Volume2 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
            <span className="truncate">{clip.voiceName}</span>
          </div>
          <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums">
            <span>{clip.sampleRate / 1000} kHz WAV</span>
            <span aria-hidden="true">·</span>
            <span>{formatByteSize(clip.byteSize)}</span>
            <span aria-hidden="true">·</span>
            <span>{clip.latencyMs} ms</span>
            <span aria-hidden="true">·</span>
            <span>ID {clip.id.slice(0, 8)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedUrl ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span>URL copiada</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copiar URL da API</span>
              </>
            )}
          </button>

          <a
            href={audioSrc}
            download={`voxcpm2-${clip.voiceId}-${clip.id.slice(0, 8)}.wav`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Baixar WAV</span>
          </a>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pausar áudio' : 'Reproduzir áudio'}
          className="w-11 h-11 rounded-xl bg-blue-700 hover:bg-blue-800 text-white flex items-center justify-center shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 cursor-pointer"
        >
          {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
        </button>

        <div className="flex-1 min-w-0">
          <canvas
            ref={canvasRef}
            onClick={handleWaveformClick}
            role="slider"
            tabIndex={0}
            aria-label="Linha do tempo da forma de onda"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            onKeyDown={(e) => {
              const audio = audioRef.current;
              if (!audio || duration <= 0) return;
              if (e.key === 'ArrowRight') {
                audio.currentTime = Math.min(duration, audio.currentTime + 2);
              } else if (e.key === 'ArrowLeft') {
                audio.currentTime = Math.max(0, audio.currentTime - 2);
              }
            }}
            className="w-full h-14 block cursor-pointer rounded-lg bg-slate-50 border border-slate-100"
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-mono text-slate-600 tabular-nums">
          {formatDuration(currentTime)} / {formatDuration(duration)}
        </span>

        <div className="flex items-center gap-1" role="group" aria-label="Velocidade de reprodução">
          <span className="text-xs text-slate-500 mr-1.5">Velocidade</span>
          {SPEED_OPTIONS.map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => setPlaybackRate(rate)}
              className={`px-2 py-1 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                playbackRate === rate
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {rate}x
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
