import { BUILTIN_VOICES, DEFAULT_VOICE_ID } from '../src/lib/voices.ts';

export function buildOpenApiSpec(serverUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'VoxCPM2 Audio Synthesis API',
      version: '1.0.0',
      description:
        'API REST de alta qualidade para geração de áudio Text-to-Speech com suporte a múltiplas vozes, diálogos com 2 locutores e vozes desenhadas (padrão: Feminina Acolhedora).',
    },
    servers: [{ url: serverUrl || 'http://localhost:3000' }],
    paths: {
      '/api/v1/voices': {
        get: {
          summary: 'Listar catálogo de vozes disponíveis',
          description:
            'Retorna todas as vozes disponíveis com suas configurações padrão de timbre, estilo e taxa de amostragem.',
          responses: {
            '200': {
              description: 'Catálogo de vozes retornado com sucesso.',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      defaultVoice: { type: 'string', example: DEFAULT_VOICE_ID },
                      total: { type: 'integer', example: BUILTIN_VOICES.length },
                      voices: { type: 'array', items: { type: 'object' } },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/api/v1/audio/speech': {
        post: {
          summary: 'Sintetizar áudio de alta qualidade (voz única ou diálogo)',
          description:
            'Converte texto em áudio WAV 24kHz mono 16-bit, PCM bruto ou JSON com base64 e URL direta. A voz padrão é "feminina-acolhedora" (VoxCPM2, voz desenhada).',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['text'],
                  properties: {
                    text: {
                      type: 'string',
                      maxLength: 4000,
                      example:
                        'Olá! Que bom receber você por aqui. Este áudio foi gerado com a voz desenhada Feminina Acolhedora.',
                    },
                    voice: {
                      type: 'string',
                      default: DEFAULT_VOICE_ID,
                      enum: BUILTIN_VOICES.map((v) => v.id),
                    },
                    voiceDesign: {
                      type: 'string',
                      maxLength: 600,
                      description:
                        'Descrição personalizada de persona vocal (opcional). Permite desenhar uma nova voz sob demanda.',
                    },
                    style: {
                      type: 'string',
                      maxLength: 600,
                      description: 'Direção adicional de prosódia, emoção e cadência.',
                    },
                    quality: {
                      type: 'string',
                      enum: ['studio', 'standard'],
                      default: 'studio',
                    },
                    format: {
                      type: 'string',
                      enum: ['wav', 'base64', 'pcm'],
                      default: 'base64',
                    },
                    mode: {
                      type: 'string',
                      enum: ['single', 'dialogue'],
                      default: 'single',
                    },
                    speakers: {
                      type: 'array',
                      minItems: 2,
                      maxItems: 2,
                      description: 'Obrigatório apenas quando mode="dialogue".',
                    },
                  },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Áudio sintetizado com sucesso (JSON para base64, binário para wav/pcm).',
            },
            '400': {
              description: 'Parâmetros inválidos na requisição.',
            },
          },
        },
      },
      '/api/v1/audio/batch': {
        post: {
          summary: 'Sintetizar múltiplos trechos em lote',
          description:
            'Processa até 8 segmentos (inclusive com vozes diferentes) e opcionalmente concatena todos em um único arquivo WAV contínuo.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['items'],
                  properties: {
                    concat: { type: 'boolean', default: true },
                    items: {
                      type: 'array',
                      minItems: 1,
                      maxItems: 8,
                      items: {
                        type: 'object',
                        required: ['text'],
                        properties: {
                          text: { type: 'string' },
                          voice: { type: 'string', default: DEFAULT_VOICE_ID },
                          style: { type: 'string' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Lote sintetizado com sucesso.' },
          },
        },
      },
      '/api/v1/audio/{id}': {
        get: {
          summary: 'Baixar ou reproduzir áudio gerado por ID',
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              schema: { type: 'string', format: 'uuid' },
            },
          ],
          responses: {
            '200': { description: 'Fluxo binário WAV/PCM.' },
            '404': { description: 'Áudio não encontrado ou expirado do cache.' },
          },
        },
      },
    },
  };
}
