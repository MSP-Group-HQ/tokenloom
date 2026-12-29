import { maskSecret } from './redact';
import type { PlanTier, ProviderConfig, ProviderType, SanitizedProvider } from './types';

export interface ProviderPreset {
  id: string;
  type: ProviderType;
  name: string;
  mark: string;
  defaultTier: PlanTier;
  allowedTiers: PlanTier[];
  defaultBaseUrl: string;
  requiresKey: boolean;
  isLocal: boolean;
  note: string;
  keyPlaceholder: string;
  docsUrl: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'openai',
    type: 'openai',
    name: 'OpenAI (ChatGPT)',
    mark: 'OA',
    defaultTier: 'paid',
    allowedTiers: ['paid'],
    defaultBaseUrl: 'https://api.openai.com/v1',
    requiresKey: true,
    isLocal: false,
    note: 'Requires an OpenAI Platform API key. ChatGPT Plus does not include API access.',
    keyPlaceholder: 'sk-proj-...',
    docsUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'anthropic',
    type: 'anthropic',
    name: 'Anthropic (Claude)',
    mark: 'AN',
    defaultTier: 'paid',
    allowedTiers: ['paid'],
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    requiresKey: true,
    isLocal: false,
    note: 'Requires an Anthropic Console API key. Claude Pro does not include API access.',
    keyPlaceholder: 'sk-ant-...',
    docsUrl: 'https://console.anthropic.com/settings/keys',
  },
  {
    id: 'gemini',
    type: 'gemini',
    name: 'Google (Gemini AI Studio)',
    mark: 'GM',
    defaultTier: 'free',
    allowedTiers: ['free', 'paid'],
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    requiresKey: true,
    isLocal: false,
    note: 'Uses Google AI Studio API key (rate-limited free tier available). Gemini Advanced web plan is separate.',
    keyPlaceholder: 'AIza...',
    docsUrl: 'https://aistudio.google.com/apikey',
  },
  {
    id: 'meta',
    type: 'meta',
    name: 'Meta (Llama)',
    mark: 'ML',
    defaultTier: 'free',
    allowedTiers: ['free', 'paid', 'local'],
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    requiresKey: true,
    isLocal: false,
    note: 'Llama models are served through your chosen host (e.g., Groq free tier, Together AI, or local Ollama).',
    keyPlaceholder: 'gsk_... or host API key',
    docsUrl: 'https://console.groq.com/keys',
  },
  {
    id: 'xai',
    type: 'xai',
    name: 'xAI (Grok)',
    mark: 'XA',
    defaultTier: 'paid',
    allowedTiers: ['paid'],
    defaultBaseUrl: 'https://api.x.ai/v1',
    requiresKey: true,
    isLocal: false,
    note: 'Requires an xAI API Console key.',
    keyPlaceholder: 'xai-...',
    docsUrl: 'https://console.x.ai/',
  },
  {
    id: 'groq',
    type: 'groq',
    name: 'Groq',
    mark: 'GQ',
    defaultTier: 'free',
    allowedTiers: ['free', 'paid'],
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    requiresKey: true,
    isLocal: false,
    note: 'Developer free tier has rate and daily token limits; paid plans lift limits.',
    keyPlaceholder: 'gsk_...',
    docsUrl: 'https://console.groq.com/keys',
  },
  {
    id: 'openrouter',
    type: 'openrouter',
    name: 'OpenRouter',
    mark: 'OR',
    defaultTier: 'free',
    allowedTiers: ['free', 'paid'],
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    requiresKey: true,
    isLocal: false,
    note: 'Supports `:free` models with rate limits or paid credit-backed models.',
    keyPlaceholder: 'sk-or-v1-...',
    docsUrl: 'https://openrouter.ai/keys',
  },
  {
    id: 'mistral',
    type: 'mistral',
    name: 'Mistral',
    mark: 'MS',
    defaultTier: 'free',
    allowedTiers: ['free', 'paid'],
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    requiresKey: true,
    isLocal: false,
    note: 'La Plateforme offers a rate-limited Experiment free tier and paid usage.',
    keyPlaceholder: 'Mistral API key',
    docsUrl: 'https://console.mistral.ai/api-keys',
  },
  {
    id: 'deepseek',
    type: 'deepseek',
    name: 'DeepSeek',
    mark: 'DS',
    defaultTier: 'paid',
    allowedTiers: ['paid'],
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    requiresKey: true,
    isLocal: false,
    note: 'Requires a DeepSeek Platform API key with top-up credits.',
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://platform.deepseek.com/api_keys',
  },
  {
    id: 'github-models',
    type: 'github-models',
    name: 'GitHub Models',
    mark: 'GH',
    defaultTier: 'free',
    allowedTiers: ['free', 'paid'],
    defaultBaseUrl: 'https://models.inference.ai.azure.com',
    requiresKey: true,
    isLocal: false,
    note: 'Requires a GitHub Personal Access Token with `models:read` permission (rate-limited free tier).',
    keyPlaceholder: 'github_pat_...',
    docsUrl: 'https://github.com/marketplace/models',
  },
  {
    id: 'ollama',
    type: 'ollama',
    name: 'Ollama Local',
    mark: 'OL',
    defaultTier: 'local',
    allowedTiers: ['local'],
    defaultBaseUrl: 'http://localhost:11434/v1',
    requiresKey: false,
    isLocal: true,
    note: 'Local Ollama service must be running on this machine. Local CLI required when deployed online.',
    keyPlaceholder: 'Optional (leave blank for local Ollama)',
    docsUrl: 'https://ollama.com/',
  },
  {
    id: 'lmstudio',
    type: 'lmstudio',
    name: 'LM Studio',
    mark: 'LM',
    defaultTier: 'local',
    allowedTiers: ['local'],
    defaultBaseUrl: 'http://localhost:1234/v1',
    requiresKey: false,
    isLocal: true,
    note: 'LM Studio local server must be started on port 1234. Local CLI required when deployed online.',
    keyPlaceholder: 'Optional (leave blank or lm-studio)',
    docsUrl: 'https://lmstudio.ai/',
  },
];

export function getPresetByType(type: ProviderType): ProviderPreset | undefined {
  return PROVIDER_PRESETS.find((p) => p.type === type);
}

export function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  return trimmed;
}

export function isLocalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1' ||
      parsed.hostname === '0.0.0.0'
    );
  } catch {
    return false;
  }
}

export function isLocalProvider(provider: Pick<ProviderConfig, 'type' | 'tier' | 'baseUrl'>): boolean {
  return (
    provider.tier === 'local' ||
    provider.type === 'ollama' ||
    provider.type === 'lmstudio' ||
    isLocalUrl(provider.baseUrl)
  );
}

export function sanitizeProviderForClient(p: ProviderConfig): SanitizedProvider {
  return {
    id: p.id,
    type: p.type,
    name: p.name,
    tier: p.tier,
    baseUrl: p.baseUrl,
    hasApiKey: Boolean(p.apiKey && p.apiKey.trim().length > 0),
    maskedKey: maskSecret(p.apiKey),
    enabled: p.enabled,
    status: p.status,
    lastTestedAt: p.lastTestedAt,
    lastTestMessage: p.lastTestMessage,
    models: p.models ?? [],
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function slugifyProviderId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return base || `custom-${Date.now().toString(36)}`;
}
