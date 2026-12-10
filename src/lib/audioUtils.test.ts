import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWavFromPcm,
  concatenateWavBuffers,
  extractWaveformPeaks,
  formatByteSize,
  formatDuration,
  isWavBuffer,
  parseWavMetadata,
  stripWavHeaderToPcm,
} from './audioUtils';

function makeSinePcm(durationSec: number, sampleRate = 24000): Uint8Array {
  const numSamples = Math.floor(durationSec * sampleRate);
  const bytes = new Uint8Array(numSamples * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < numSamples; i++) {
    const val = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 16000);
    view.setInt16(i * 2, val, true);
  }
  return bytes;
}

test('buildWavFromPcm and parseWavMetadata round-trip accurately', () => {
  const pcm = makeSinePcm(1.0, 24000);
  const wav = buildWavFromPcm(pcm, { sampleRate: 24000, channels: 1, bitsPerSample: 16 });

  assert.equal(isWavBuffer(wav), true);
  assert.equal(wav.byteLength, 44 + pcm.byteLength);

  const meta = parseWavMetadata(wav);
  assert.equal(meta.sampleRate, 24000);
  assert.equal(meta.channels, 1);
  assert.equal(meta.bitsPerSample, 16);
  assert.equal(meta.dataSize, pcm.byteLength);
  assert.equal(meta.durationSeconds, 1);
});

test('concatenateWavBuffers strips inner headers and sums durations', () => {
  const wavA = buildWavFromPcm(makeSinePcm(0.5, 24000));
  const wavB = buildWavFromPcm(makeSinePcm(0.75, 24000));
  const merged = concatenateWavBuffers([wavA, wavB]);

  assert.equal(isWavBuffer(merged), true);
  const meta = parseWavMetadata(merged);
  assert.equal(meta.durationSeconds, 1.25);
  assert.equal(stripWavHeaderToPcm(merged).byteLength, Math.floor(1.25 * 24000) * 2);
});

test('extractWaveformPeaks returns bounded normalized amplitudes', () => {
  const wav = buildWavFromPcm(makeSinePcm(0.4, 24000));
  const peaks = extractWaveformPeaks(wav, 32);
  assert.equal(peaks.length, 32);
  assert.ok(peaks.every((p) => p >= 0.08 && p <= 1));
  assert.ok(Math.max(...peaks) > 0.9);
});

test('formatDuration and formatByteSize format cleanly', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(65.4), '1:05');
  assert.equal(formatByteSize(512), '512 B');
  assert.equal(formatByteSize(24576), '24.0 KB');
  assert.equal(formatByteSize(1572864), '1.50 MB');
});
