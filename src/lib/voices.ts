export type PrebuiltVoiceName = 'Kore' | 'Zephyr' | 'Charon' | 'Puck' | 'Fenrir';

export type VoiceCategory = 'voz-desenhada' | 'estudio';

export type VoiceGender = 'Feminina' | 'Masculina';

export interface VoiceProfile {
  id: string;
  name: string;
  subtitle: string;
  gender: VoiceGender;
  category: VoiceCategory;
  featured?: boolean;
  isCustom?: boolean;
  prebuiltVoice: PrebuiltVoiceName;
  qualityTier: 'studio' | 'standard';
  language: string;
  sampleRate: number;
  defaultStyle: string;
  description: string;
  sampleText: string;
  useCases: string[];
}

export const DEFAULT_VOICE_ID = 'feminina-acolhedora';

export const PREBUILT_VOICES: { id: PrebuiltVoiceName; label: string; gender: VoiceGender; timbre: string }[] = [
  { id: 'Kore', label: 'Kore — Feminina suave', gender: 'Feminina', timbre: 'Calorosa, equilibrada e cristalina' },
  { id: 'Zephyr', label: 'Zephyr — Feminina expressiva', gender: 'Feminina', timbre: 'Brilhante, leve e articulada' },
  { id: 'Charon', label: 'Charon — Masculina grave', gender: 'Masculina', timbre: 'Profunda, firme e institucional' },
  { id: 'Puck', label: 'Puck — Masculina conversacional', gender: 'Masculina', timbre: 'Dinâmica, jovem e espontânea' },
  { id: 'Fenrir', label: 'Fenrir — Masculina barítono', gender: 'Masculina', timbre: 'Quente, narrativa e cinematográfica' },
];

export const BUILTIN_VOICES: VoiceProfile[] = [
  {
    id: 'feminina-acolhedora',
    name: 'Feminina Acolhedora',
    subtitle: 'VoxCPM2 · Voz desenhada',
    gender: 'Feminina',
    category: 'voz-desenhada',
    featured: true,
    prebuiltVoice: 'Kore',
    qualityTier: 'studio',
    language: 'pt-BR',
    sampleRate: 24000,
    defaultStyle:
      'Voz feminina acolhedora, calorosa, serena, empática e natural em português do Brasil, com timbre aveludado, sorriso sutil na fala, dicção cristalina e ritmo confortável.',
    description:
      'Voz desenhada padrão do VoxCPM2. Ideal para atendimento humanizado, narrações acolhedoras, podcasts intimistas, meditação guiada e assistentes virtuais.',
    sampleText:
      'Olá! Seja muito bem-vindo ao atendimento do nosso escritório de advocacia. Estamos aqui para ouvir o seu caso com atenção, sigilo e clareza em cada etapa. Como posso ajudar você hoje?',
    useCases: ['Atendimento e URA', 'Narração humanizada', 'Escritórios e consultorias'],
  },
  {
    id: 'narradora-editorial',
    name: 'Narradora Editorial',
    subtitle: 'VoxCPM2 · Voz desenhada',
    gender: 'Feminina',
    category: 'voz-desenhada',
    prebuiltVoice: 'Zephyr',
    qualityTier: 'studio',
    language: 'pt-BR',
    sampleRate: 24000,
    defaultStyle:
      'Voz feminina editorial, expressiva, articulada e envolvente em português do Brasil, cadência fluida de podcast e documentário, com ênfases naturais e respiração suave.',
    description:
      'Entonação jornalística e literária com excelente controle de pausas para artigos longos, audiolivros, boletins informativos e documentários.',
    sampleText:
      'Nos últimos anos, a síntese neural de voz transformou a forma como ouvimos histórias. Agora, cada pausa e inflexão acompanha o ritmo natural da leitura editorial.',
    useCases: ['Audiolivros', 'Podcasts', 'Artigos em áudio'],
  },
  {
    id: 'locutor-institucional',
    name: 'Locutor Institucional',
    subtitle: 'VoxCPM2 · Voz desenhada',
    gender: 'Masculina',
    category: 'voz-desenhada',
    prebuiltVoice: 'Charon',
    qualityTier: 'studio',
    language: 'pt-BR',
    sampleRate: 24000,
    defaultStyle:
      'Voz masculina grave, segura, institucional e confiável em português do Brasil, postura de estúdio de rádio, dicção impecável e projeção equilibrada.',
    description:
      'Presença vocal sólida e confiável desenhada para apresentações corporativas, manifestos de marca, treinamentos executivos e vinhetas institucionais.',
    sampleText:
      'Bem-vindos à nossa plataforma de áudio em escala. Tecnologia de síntese precisa, pronta para integrar múltiplas vozes ao seu produto em poucos segundos.',
    useCases: ['Vídeos corporativos', 'Jornalismo', 'Apresentações'],
  },
  {
    id: 'apresentador-dinamico',
    name: 'Apresentador Dinâmico',
    subtitle: 'VoxCPM2 · Voz desenhada',
    gender: 'Masculina',
    category: 'voz-desenhada',
    prebuiltVoice: 'Puck',
    qualityTier: 'studio',
    language: 'pt-BR',
    sampleRate: 24000,
    defaultStyle:
      'Voz masculina energética, simpática, conversacional e contemporânea em português do Brasil, ritmo ágil e envolvente de apresentador de podcast e tecnologia.',
    description:
      'Perfeita para diálogos com duas vozes, vídeos explicativos, demonstrações de produto e conteúdo dinâmico para redes sociais.',
    sampleText:
      'E aí, tudo bem? Hoje vamos testar uma API de áudio com múltiplas vozes e qualidade de estúdio que funciona direto no seu fluxo de desenvolvimento.',
    useCases: ['Diálogos e podcasts', 'Vídeos explicativos', 'Demos de produto'],
  },
  {
    id: 'mentora-didatica',
    name: 'Mentora Didática',
    subtitle: 'VoxCPM2 · Estúdio rápido',
    gender: 'Feminina',
    category: 'estudio',
    prebuiltVoice: 'Kore',
    qualityTier: 'standard',
    language: 'pt-BR',
    sampleRate: 24000,
    defaultStyle:
      'Voz feminina clara, didática, calma e estruturada em português do Brasil, ótima articulação para instruções passo a passo e baixa latência.',
    description:
      'Otimizada para alto volume e resposta ágil em tutoriais, acessibilidade, leitores de tela e fluxos automatizados de atendimento.',
    sampleText:
      'Para começar a integração, envie uma requisição POST para o endpoint de síntese informando o texto desejado e o identificador da voz escolhida.',
    useCases: ['Educação e EAD', 'Acessibilidade', 'Alto volume'],
  },
  {
    id: 'contador-historias',
    name: 'Contador de Histórias',
    subtitle: 'VoxCPM2 · Voz desenhada',
    gender: 'Masculina',
    category: 'voz-desenhada',
    prebuiltVoice: 'Fenrir',
    qualityTier: 'studio',
    language: 'pt-BR',
    sampleRate: 24000,
    defaultStyle:
      'Voz masculina barítono quente, cinematográfica e expressiva em português do Brasil, ritmo dramático controlado e grande riqueza emocional para narração de histórias.',
    description:
      'Timbre encorpado com nuances dramáticas para ficção em áudio, jogos narrativos, trailers e experiências imersivas.',
    sampleText:
      'Quando as luzes do estúdio se apagaram, apenas o som suave da chuva atravessava a janela — e foi ali que a primeira gravação ganhou vida.',
    useCases: ['Ficção e audiodramas', 'Jogos narrativos', 'Trailers'],
  },
];

export function findVoiceById(id: string | undefined, customVoices: VoiceProfile[] = []): VoiceProfile | undefined {
  if (!id) return undefined;
  const normalized = id.trim().toLowerCase();
  return [...BUILTIN_VOICES, ...customVoices].find((v) => v.id.toLowerCase() === normalized);
}

export function slugifyVoiceId(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'voz-desenhada';
}
