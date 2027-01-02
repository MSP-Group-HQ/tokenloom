export interface ProviderBrand {
  slug: string;
  color: string;
  monochrome?: boolean;
  label: string;
}

const PROVIDER_BRANDS: Record<string, ProviderBrand> = {
  openai: { slug: 'openai', color: '#111827', monochrome: true, label: 'OpenAI' },
  anthropic: { slug: 'anthropic', color: '#D97757', label: 'Anthropic' },
  gemini: { slug: 'gemini', color: '#4F6BED', label: 'Gemini' },
  meta: { slug: 'meta', color: '#0866FF', label: 'Meta' },
  xai: { slug: 'xai', color: '#111827', monochrome: true, label: 'xAI' },
  groq: { slug: 'groq', color: '#F55036', label: 'Groq' },
  openrouter: { slug: 'openrouter', color: '#6467F2', label: 'OpenRouter' },
  mistral: { slug: 'mistral', color: '#FA520F', label: 'Mistral' },
  deepseek: { slug: 'deepseek', color: '#4D6BFE', label: 'DeepSeek' },
  'github-models': { slug: 'github-models', color: '#181717', monochrome: true, label: 'GitHub Models' },
  ollama: { slug: 'ollama', color: '#111827', monochrome: true, label: 'Ollama' },
  lmstudio: { slug: 'lmstudio', color: '#5B5BD6', label: 'LM Studio' },
};

const NAME_ALIASES: Array<[RegExp, string]> = [
  [/\bopenai\b|\bchatgpt\b/i, 'openai'],
  [/\banthropic\b|\bclaude\b/i, 'anthropic'],
  [/\bgemini\b|\bgoogle\b/i, 'gemini'],
  [/\bmeta\b|\bllama\b/i, 'meta'],
  [/\bxai\b|\bgrok\b/i, 'xai'],
  [/\bgroq\b/i, 'groq'],
  [/\bopenrouter\b/i, 'openrouter'],
  [/\bmistral\b/i, 'mistral'],
  [/\bdeepseek\b/i, 'deepseek'],
  [/\bgithub models\b/i, 'github-models'],
  [/\bollama\b/i, 'ollama'],
  [/\blm ?studio\b/i, 'lmstudio'],
];

export function getProviderBrand(
  provider: { id?: string; type?: string; name?: string } | string,
): ProviderBrand | null {
  if (typeof provider === 'string') {
    const key = provider.toLowerCase();
    return PROVIDER_BRANDS[key] ?? null;
  }

  const candidates = [provider.id, provider.type].filter(Boolean) as string[];
  for (const candidate of candidates) {
    const key = candidate.toLowerCase();
    if (PROVIDER_BRANDS[key]) return PROVIDER_BRANDS[key];
  }

  const name = provider.name || '';
  for (const [pattern, key] of NAME_ALIASES) {
    if (pattern.test(name)) return PROVIDER_BRANDS[key];
  }

  return null;
}

export function getProviderInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s/_-]+/)
    .filter(Boolean);
  if (words.length === 0) return 'TL';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}
