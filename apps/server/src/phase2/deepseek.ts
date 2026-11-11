import type { AgentTaskError } from '@tessera/protocol';
import type { DeepSeekConfig } from './env';

export interface ProviderMessage {
  role: 'system' | 'user';
  content: string;
}

export interface ProviderRequest {
  messages: ProviderMessage[];
}

export interface ProviderUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ProviderResult {
  content: string;
  model: string;
  usage: ProviderUsage;
  finishReason: string | null;
  latencyMs: number;
}

export interface ChatProvider {
  readonly model: string;
  complete(request: ProviderRequest): Promise<ProviderResult>;
}

export class LLMError extends Error {
  readonly code: AgentTaskError['code'];
  readonly retryable: boolean;
  readonly status: number | null;

  constructor(
    code: AgentTaskError['code'],
    message: string,
    options: { retryable?: boolean; status?: number | null } = {},
  ) {
    super(message);
    this.name = 'LLMError';
    this.code = code;
    this.retryable = options.retryable ?? false;
    this.status = options.status ?? null;
  }
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/**
 * DeepSeek official OpenAI-compatible chat provider.
 *
 * Verified against api-docs.deepseek.com on 2026-11-11:
 * - base URL: https://api.deepseek.com, endpoint /chat/completions
 * - models: deepseek-flash, deepseek-v4-pro
 * - thinking: { type: 'disabled' } for non-thinking mode
 * - response_format: { type: 'json_object' } for JSON Output
 */
export class DeepSeekProvider implements ChatProvider {
  readonly model: string;
  private readonly config: DeepSeekConfig;
  private readonly fetchImpl: typeof fetch;

  constructor(config: DeepSeekConfig, fetchImpl: typeof fetch = fetch) {
    if (!config.apiKey) {
      throw new LLMError('LIVE_NOT_CONFIGURED', 'DEEPSEEK_API_KEY is not configured.', {
        retryable: false,
      });
    }
    this.config = config;
    this.model = config.model;
    this.fetchImpl = fetchImpl;
  }

  async complete(request: ProviderRequest): Promise<ProviderResult> {
    const started = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const response = await this.fetchImpl(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.config.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          messages: request.messages,
          stream: false,
          // Explicit non-thinking mode; verified API parameter.
          thinking: { type: 'disabled' },
          response_format: { type: 'json_object' },
          max_tokens: this.config.maxTokens,
          temperature: this.config.temperature,
        }),
      });

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new LLMError(
          'LLM_HTTP_ERROR',
          `DeepSeek returned HTTP ${response.status}${body ? `: ${body.slice(0, 500)}` : ''}`,
          { retryable: response.status >= 500 || response.status === 429, status: response.status },
        );
      }

      const body = (await response.json()) as {
        model?: string;
        choices?: Array<{
          message?: { content?: string | null };
          finish_reason?: string | null;
        }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
      };

      const choice = body.choices?.[0];
      const content = choice?.message?.content ?? '';
      if (!content.trim()) {
        throw new LLMError(
          'LLM_EMPTY_CONTENT',
          'DeepSeek returned empty JSON content (JSON Output can blank non-JSON output).',
          { retryable: true },
        );
      }

      return {
        content,
        model: body.model ?? this.model,
        usage: {
          promptTokens: asNumber(body.usage?.prompt_tokens),
          completionTokens: asNumber(body.usage?.completion_tokens),
          totalTokens: asNumber(body.usage?.total_tokens),
        },
        finishReason: choice?.finish_reason ?? null,
        latencyMs: Date.now() - started,
      };
    } catch (error) {
      if (error instanceof LLMError) throw error;
      if (error instanceof Error && error.name === 'AbortError') {
        throw new LLMError('LLM_TIMEOUT', `DeepSeek request timed out after ${this.config.timeoutMs}ms.`, {
          retryable: true,
        });
      }
      throw new LLMError(
        'LLM_NETWORK_ERROR',
        error instanceof Error ? error.message : 'Could not reach DeepSeek.',
        { retryable: true },
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}
