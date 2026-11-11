import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_ENV = fileURLToPath(new URL('../../../../.env', import.meta.url));
const SERVER_ENV = fileURLToPath(new URL('../../.env', import.meta.url));

let envLoaded = false;

/**
 * Load .env without adding a dependency. Node 24 provides loadEnvFile.
 * Explicitly set process env values still win because we only load once.
 */
export function loadLocalEnv(): void {
  if (envLoaded) return;
  envLoaded = true;
  for (const candidate of [ROOT_ENV, SERVER_ENV]) {
    if (!existsSync(candidate)) continue;
    try {
      process.loadEnvFile(candidate);
    } catch {
      // A malformed .env should not crash the app; configuration errors are
      // reported by the Live endpoint instead.
    }
  }
}

export interface DeepSeekConfig {
  apiKey: string | null;
  baseUrl: string;
  model: string;
  fallbackModel: string;
  timeoutMs: number;
  maxTokens: number;
  temperature: number;
  maxComponents: number;
  maxDepth: number;
  configured: boolean;
}

function numberEnv(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function getDeepSeekConfig(env: NodeJS.ProcessEnv = process.env): DeepSeekConfig {
  loadLocalEnv();
  const apiKey = env.DEEPSEEK_API_KEY?.trim() || null;
  const baseUrl = (env.DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com').replace(/\/+$/, '');
  return {
    apiKey,
    baseUrl,
    model: env.DEEPSEEK_MODEL?.trim() || 'deepseek-flash',
    fallbackModel: env.DEEPSEEK_FALLBACK_MODEL?.trim() || 'deepseek-v4-pro',
    timeoutMs: numberEnv(env.LLM_TIMEOUT_MS, 20_000, 1_000, 120_000),
    maxTokens: numberEnv(env.LLM_MAX_TOKENS, 4096, 256, 16_384),
    temperature: numberEnv(env.LLM_TEMPERATURE, 0.3, 0, 2),
    maxComponents: numberEnv(env.LLM_MAX_COMPONENTS, 80, 10, 200),
    maxDepth: numberEnv(env.LLM_MAX_DEPTH, 8, 2, 16),
    configured: Boolean(apiKey),
  };
}

export function describeConfig(): {
  configured: boolean;
  baseUrl: string;
  model: string;
  fallbackModel: string;
  timeoutMs: number;
  maxTokens: number;
} {
  const config = getDeepSeekConfig();
  return {
    configured: config.configured,
    baseUrl: config.baseUrl,
    model: config.model,
    fallbackModel: config.fallbackModel,
    timeoutMs: config.timeoutMs,
    maxTokens: config.maxTokens,
  };
}

export const ENV_PATHS = { root: ROOT_ENV, server: SERVER_ENV };
export const REPO_ROOT = path.dirname(ROOT_ENV);
