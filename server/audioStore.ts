import crypto from 'node:crypto';

export interface StoredAudioClip {
  id: string;
  buffer: Uint8Array;
  mimeType: string;
  extension: 'wav' | 'pcm';
  voiceId: string;
  voiceName: string;
  durationSeconds: number;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  createdAt: string;
}

const MAX_CLIPS = 30;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const clipStore = new Map<string, StoredAudioClip>();
let totalStoredBytes = 0;

function evictIfNeeded(incomingBytes: number): void {
  while (
    clipStore.size >= MAX_CLIPS ||
    (totalStoredBytes + incomingBytes > MAX_TOTAL_BYTES && clipStore.size > 0)
  ) {
    const oldestKey = clipStore.keys().next().value;
    if (!oldestKey) break;
    const removed = clipStore.get(oldestKey);
    if (removed) {
      totalStoredBytes -= removed.buffer.byteLength;
    }
    clipStore.delete(oldestKey);
  }
}

export function saveAudioClip(
  clip: Omit<StoredAudioClip, 'id' | 'createdAt'>
): StoredAudioClip {
  const id = crypto.randomUUID();
  const entry: StoredAudioClip = {
    ...clip,
    id,
    createdAt: new Date().toISOString(),
  };

  evictIfNeeded(entry.buffer.byteLength);
  clipStore.set(id, entry);
  totalStoredBytes += entry.buffer.byteLength;
  return entry;
}

export function getAudioClip(id: string): StoredAudioClip | undefined {
  if (!UUID_REGEX.test(id)) {
    return undefined;
  }
  const entry = clipStore.get(id);
  if (!entry) return undefined;
  // Refresh LRU order
  clipStore.delete(id);
  clipStore.set(id, entry);
  return entry;
}

export function listRecentClipsMeta(): Omit<StoredAudioClip, 'buffer'>[] {
  return Array.from(clipStore.values())
    .reverse()
    .map(({ buffer: _buffer, ...meta }) => meta);
}
