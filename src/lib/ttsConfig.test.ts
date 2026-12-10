import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCodeSnippet,
  buildStyleDirection,
  MAX_TEXT_LENGTH,
  parseDialogueScript,
  validateSpeechRequest,
} from './ttsConfig';
import { DEFAULT_VOICE_ID } from './voices';

test('validateSpeechRequest defaults to feminina-acolhedora and studio model', () => {
  const result = validateSpeechRequest({ text: 'Olá, seja bem-vindo ao estúdio.' });
  assert.equal(result.ok, true);
  if (result.ok && result.data.mode === 'single') {
    assert.equal(result.data.voiceId, DEFAULT_VOICE_ID);
    assert.equal(result.data.voiceName, 'Feminina Acolhedora');
    assert.equal(result.data.prebuiltVoice, 'Kore');
    assert.equal(result.data.model, 'gemini-3.8-flash-tts');
    assert.equal(result.data.format, 'base64');
  }
});

test('validateSpeechRequest rejects empty text and oversized text', () => {
  const empty = validateSpeechRequest({ text: '   ' });
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.field, 'text');

  const tooLong = validateSpeechRequest({ text: 'a'.repeat(MAX_TEXT_LENGTH + 1) });
  assert.equal(tooLong.ok, false);
  if (!tooLong.ok) assert.equal(tooLong.field, 'text');
});

test('validateSpeechRequest allows custom voiceDesign without builtin voice id', () => {
  const result = validateSpeechRequest({
    text: 'Teste de voz desenhada personalizada.',
    voice: 'minha-voz-custom',
    voiceDesign: 'Voz feminina jovem, otimista e suave',
    baseVoice: 'Zephyr',
    format: 'wav',
  });
  assert.equal(result.ok, true);
  if (result.ok && result.data.mode === 'single') {
    assert.equal(result.data.prebuiltVoice, 'Zephyr');
    assert.equal(result.data.model, 'gemini-3.8-flash-tts');
    assert.equal(result.data.format, 'wav');
  }
});

test('validateSpeechRequest validates dual-speaker dialogue mode strictly', () => {
  const missingSpeakers = validateSpeechRequest({
    mode: 'dialogue',
    text: 'Ana: Olá!\nLucas: Tudo bem?',
    speakers: [{ speaker: 'Ana', voice: 'feminina-acolhedora' }],
  });
  assert.equal(missingSpeakers.ok, false);

  const validDialogue = validateSpeechRequest({
    mode: 'dialogue',
    text: 'Ana: Olá! <breath> Que bom falar com você.\nLucas: |mhm| Com certeza, o áudio ficou incrível.',
    speakers: [
      { speaker: 'Ana', voice: 'feminina-acolhedora' },
      { speaker: 'Lucas', voice: 'apresentador-dinamico' },
    ],
  });
  assert.equal(validDialogue.ok, true);
  if (validDialogue.ok && validDialogue.data.mode === 'dialogue') {
    assert.equal(validDialogue.data.turns.length, 2);
    assert.equal(validDialogue.data.speakers[0].prebuiltVoice, 'Kore');
    assert.equal(validDialogue.data.speakers[1].prebuiltVoice, 'Puck');
    assert.equal(validDialogue.data.model, 'gemini-3.8-flash-tts');
  }
});

test('parseDialogueScript assigns alternating fallback speakers for unlabeled lines', () => {
  const turns = parseDialogueScript('Primeira fala\nSegunda fala\nAna: Terceira fala', 'Ana', 'Lucas');
  assert.equal(turns.length, 3);
  assert.equal(turns[0].speaker, 'Ana');
  assert.equal(turns[1].speaker, 'Lucas');
  assert.equal(turns[2].speaker, 'Ana');
  assert.equal(turns[2].text, 'Terceira fala');
});

test('buildStyleDirection and buildCodeSnippet compose expected output', () => {
  const style = buildStyleDirection('Voz acolhedora', '', 'calmo', 'suave');
  assert.ok(style.includes('Voz acolhedora'));
  assert.ok(style.includes('Ritmo calmo'));
  assert.ok(style.includes('Entonação suave'));

  const curl = buildCodeSnippet('curl', 'https://api.exemplo.com/', {
    text: 'Olá mundo',
    voice: DEFAULT_VOICE_ID,
    quality: 'studio',
    format: 'wav',
  });
  assert.ok(curl.includes('https://api.exemplo.com/api/v1/audio/speech'));
  assert.ok(curl.includes('feminina-acolhedora'));
  assert.ok(curl.includes('--output voxcpm2-audio.wav'));
});
