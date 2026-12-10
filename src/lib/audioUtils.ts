export interface WavMetadata {
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
  dataOffset: number;
  dataSize: number;
  durationSeconds: number;
  byteSize: number;
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[offset + i] ?? 0);
  }
  return out;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

export function isWavBuffer(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 44) return false;
  return readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WAVE';
}

export function parseWavMetadata(bytes: Uint8Array): WavMetadata {
  if (!isWavBuffer(bytes)) {
    throw new Error('Invalid WAV header: expected RIFF/WAVE format.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  let channels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataOffset = 44;
  let dataSize = Math.max(0, bytes.byteLength - 44);
  let foundFmt = false;
  let foundData = false;

  while (offset + 8 <= bytes.byteLength) {
    const chunkId = readAscii(bytes, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const bodyStart = offset + 8;

    if (chunkId === 'fmt ' && bodyStart + 16 <= bytes.byteLength) {
      channels = view.getUint16(bodyStart + 2, true) || 1;
      sampleRate = view.getUint32(bodyStart + 4, true) || 24000;
      bitsPerSample = view.getUint16(bodyStart + 14, true) || 16;
      foundFmt = true;
    } else if (chunkId === 'data') {
      dataOffset = bodyStart;
      dataSize = Math.min(chunkSize, Math.max(0, bytes.byteLength - bodyStart));
      foundData = true;
      break;
    }

    const paddedSize = chunkSize + (chunkSize % 2);
    offset = bodyStart + paddedSize;
  }

  if (!foundFmt && !foundData) {
    throw new Error('WAV chunks fmt/data not found.');
  }

  const bytesPerSecond = sampleRate * channels * (bitsPerSample / 8);
  const durationSeconds = bytesPerSecond > 0 ? Number((dataSize / bytesPerSecond).toFixed(2)) : 0;

  return {
    channels,
    sampleRate,
    bitsPerSample,
    dataOffset,
    dataSize,
    durationSeconds,
    byteSize: bytes.byteLength,
  };
}

export function buildWavFromPcm(
  pcmBytes: Uint8Array,
  options: { sampleRate?: number; channels?: number; bitsPerSample?: number } = {}
): Uint8Array {
  const sampleRate = options.sampleRate ?? 24000;
  const channels = options.channels ?? 1;
  const bitsPerSample = options.bitsPerSample ?? 16;
  const blockAlign = channels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;
  const dataSize = pcmBytes.byteLength;

  const out = new Uint8Array(44 + dataSize);
  const view = new DataView(out.buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);
  out.set(pcmBytes, 44);

  return out;
}

export function stripWavHeaderToPcm(bytes: Uint8Array): Uint8Array {
  if (!isWavBuffer(bytes)) {
    return bytes;
  }
  const meta = parseWavMetadata(bytes);
  return bytes.subarray(meta.dataOffset, meta.dataOffset + meta.dataSize);
}

export function concatenateWavBuffers(clips: Uint8Array[]): Uint8Array {
  if (clips.length === 0) {
    return buildWavFromPcm(new Uint8Array(0));
  }
  if (clips.length === 1) {
    return isWavBuffer(clips[0]) ? clips[0] : buildWavFromPcm(clips[0]);
  }

  let sampleRate = 24000;
  let channels = 1;
  let bitsPerSample = 16;

  if (isWavBuffer(clips[0])) {
    const meta = parseWavMetadata(clips[0]);
    sampleRate = meta.sampleRate;
    channels = meta.channels;
    bitsPerSample = meta.bitsPerSample;
  }

  const pcmSegments = clips.map((clip) => stripWavHeaderToPcm(clip));
  const totalBytes = pcmSegments.reduce((sum, seg) => sum + seg.byteLength, 0);
  const combinedPcm = new Uint8Array(totalBytes);

  let cursor = 0;
  for (const seg of pcmSegments) {
    combinedPcm.set(seg, cursor);
    cursor += seg.byteLength;
  }

  return buildWavFromPcm(combinedPcm, { sampleRate, channels, bitsPerSample });
}

export function extractWaveformPeaks(wavBytes: Uint8Array, barCount = 64): number[] {
  const pcm = stripWavHeaderToPcm(wavBytes);
  const sampleCount = Math.floor(pcm.byteLength / 2);
  if (sampleCount === 0 || barCount <= 0) {
    return Array.from({ length: Math.max(0, barCount) }, () => 0.08);
  }

  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const samplesPerBar = Math.max(1, Math.floor(sampleCount / barCount));
  const rawPeaks: number[] = [];
  let maxPeak = 0.01;

  for (let b = 0; b < barCount; b++) {
    const start = b * samplesPerBar;
    const end = Math.min(sampleCount, start + samplesPerBar);
    const step = Math.max(1, Math.floor((end - start) / 48));
    let peak = 0;
    for (let i = start; i < end; i += step) {
      const sample = Math.abs(view.getInt16(i * 2, true)) / 32768;
      if (sample > peak) peak = sample;
    }
    rawPeaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  return rawPeaks.map((p) => Number(Math.max(0.08, Math.min(1, p / maxPeak)).toFixed(3)));
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
