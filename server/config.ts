// Konfiguration über Umgebungsvariablen.

import { resolve } from 'node:path';

function num(name: string, fallback: number): number {
  const v = process.env[name];
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`Umgebungsvariable ${name} ist keine Zahl: ${v}`);
  return n;
}

function str(name: string, fallback: string): string {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
}

export type LlmMode = 'off' | 'llamacpp' | 'openai';

export interface AppConfig {
  port: number;
  host: string;
  tickMs: number;
  seed: number;
  dataDir: string;
  publicDir: string;
  saveIntervalMs: number;
  maxClients: number;
  llm: {
    mode: LlmMode;
    url: string;
    apiKey: string;
    model: string;
    timeoutMs: number;
    maxQueue: number;
    maxTokens: number;
  };
}

export function loadConfig(): AppConfig {
  const mode = str('LLM_MODE', 'off') as LlmMode;
  if (!['off', 'llamacpp', 'openai'].includes(mode)) throw new Error(`LLM_MODE muss off, llamacpp oder openai sein, nicht ${mode}`);
  return {
    port: num('PORT', 3000),
    host: str('HOST', '0.0.0.0'),
    tickMs: Math.max(100, num('TICK_MS', 1000)),
    seed: num('SEED', Math.floor(Math.random() * 2 ** 31)),
    dataDir: resolve(str('DATA_DIR', 'data')),
    publicDir: resolve(str('PUBLIC_DIR', 'dist/public')),
    saveIntervalMs: Math.max(5000, num('SAVE_INTERVAL_MS', 30000)),
    maxClients: num('MAX_CLIENTS', 200),
    llm: {
      mode,
      url: str('LLM_URL', mode === 'openai' ? 'https://api.openai.com' : 'http://127.0.0.1:8080'),
      apiKey: str('LLM_API_KEY', ''),
      model: str('LLM_MODEL', 'qwen2.5-0.5b-instruct'),
      timeoutMs: num('LLM_TIMEOUT_MS', 20000),
      maxQueue: num('LLM_MAX_QUEUE', 12),
      maxTokens: num('LLM_MAX_TOKENS', 96),
    },
  };
}
