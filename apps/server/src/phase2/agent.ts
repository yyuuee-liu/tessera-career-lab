import { randomUUID } from 'node:crypto';
import type {
  AgentRunMeta,
  AgentTaskError,
  AgentTaskRequest,
  AgentTaskResponse,
  SurfaceDraft,
  SurfaceDraftViewType,
} from '@tessera/protocol';
import { getDeepSeekConfig, type DeepSeekConfig } from './env';
import { DeepSeekProvider, LLMError, type ChatProvider, type ProviderMessage } from './deepseek';
import { buildAgentContext, type RecentAction } from './context';
import { buildRepairPrompt, buildSystemPrompt, buildUserPrompt } from './prompts';
import {
  DraftError,
  formatDraftIssues,
  parseDraftJson,
  validateDraft,
} from './draft';
import { compileDraft } from './compiler';
import { buildStageSurface } from '../phase1/surfaces';
import { validateA2uiMessages } from './catalog';
import { logAgentRun } from './logger';

export interface AgentDeps {
  config?: DeepSeekConfig;
  provider?: ChatProvider;
  recentActions?: RecentAction[];
}

function zeroUsage() {
  return { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
}

function baseMeta(input: {
  runId: string;
  mode: 'mock' | 'live';
  model: string;
  stage: AgentTaskRequest['stage'];
  viewType: SurfaceDraftViewType | null;
  latencyMs: number;
  usage: ReturnType<typeof zeroUsage>;
  repaired: boolean;
  repairCount: number;
  validationErrors: string[];
  sourceIds: string[];
  liveConfigured: boolean;
}): AgentRunMeta {
  return { ...input };
}

function errorResponse(input: {
  mode: 'mock' | 'live';
  stage: AgentTaskRequest['stage'];
  surfaceId: string;
  surfaceEpoch: number;
  runId: string;
  model: string;
  liveConfigured: boolean;
  latencyMs: number;
  usage: ReturnType<typeof zeroUsage>;
  repairCount: number;
  validationErrors: string[];
  error: AgentTaskError;
}): AgentTaskResponse {
  const meta = baseMeta({
    runId: input.runId,
    mode: input.mode,
    model: input.model,
    stage: input.stage,
    viewType: null,
    latencyMs: input.latencyMs,
    usage: input.usage,
    repaired: input.repairCount > 0,
    repairCount: input.repairCount,
    validationErrors: input.validationErrors,
    sourceIds: [],
    liveConfigured: input.liveConfigured,
  });
  logAgentRun({
    runId: input.runId,
    mode: input.mode,
    model: input.model,
    stage: input.stage,
    status: 'error',
    errorCode: input.error.code,
    latencyMs: input.latencyMs,
    usage: input.usage,
    repaired: input.repairCount > 0,
    repairCount: input.repairCount,
    validationErrors: input.validationErrors.slice(0, 5),
    viewType: null,
    componentCount: 0,
  });
  return {
    ok: false,
    mode: input.mode,
    stage: input.stage,
    surfaceId: input.surfaceId,
    surfaceEpoch: input.surfaceEpoch,
    messages: [],
    meta,
    error: input.error,
  };
}

function mapError(error: unknown): AgentTaskError {
  if (error instanceof LLMError) {
    return { code: error.code, message: error.message, retryable: error.retryable };
  }
  if (error instanceof DraftError) {
    return {
      code: error.code === 'UNKNOWN_SOURCE' ? 'UNKNOWN_SOURCE' : 'INVALID_DRAFT',
      message: error.issues.slice(0, 3).join('; '),
      retryable: true,
    };
  }
  return {
    code: 'INTERNAL_ERROR',
    message: error instanceof Error ? error.message : 'Agent generation failed.',
    retryable: true,
  };
}

function buildMockResponse(input: AgentTaskRequest, config: DeepSeekConfig, startedAt: number): AgentTaskResponse {
  const runId = randomUUID();
  const surfaceId = `agent-mock-${input.stage}-${runId}`;
  const messages = buildStageSurface(input.stage, input.workspace, surfaceId);
  const validation = validateA2uiMessages(messages);
  const latencyMs = Date.now() - startedAt;
  const usage = zeroUsage();

  if (!validation.ok) {
    return errorResponse({
      mode: 'mock',
      stage: input.stage,
      surfaceId,
      surfaceEpoch: input.surfaceEpoch,
      runId,
      model: 'mock-deterministic',
      liveConfigured: config.configured,
      latencyMs,
      usage,
      repairCount: 0,
      validationErrors: validation.errors,
      error: { code: 'INVALID_A2UI', message: validation.errors.join('; '), retryable: false },
    });
  }

  const meta = baseMeta({
    runId,
    mode: 'mock',
    model: 'mock-deterministic',
    stage: input.stage,
    viewType: 'custom',
    latencyMs,
    usage,
    repaired: false,
    repairCount: 0,
    validationErrors: [],
    sourceIds: ['src-mock-phase1'],
    liveConfigured: config.configured,
  });
  logAgentRun({
    runId,
    mode: 'mock',
    model: 'mock-deterministic',
    stage: input.stage,
    status: 'success',
    latencyMs,
    usage,
    repaired: false,
    repairCount: 0,
    validationErrors: [],
    viewType: 'custom',
    componentCount: messages.reduce((count, message) => ('updateComponents' in message ? message.updateComponents.components.length : count), 0),
  });
  return {
    ok: true,
    mode: 'mock',
    stage: input.stage,
    surfaceId,
    surfaceEpoch: input.surfaceEpoch,
    messages,
    meta,
  };
}

/**
 * Phase 2A agent service. Mock and Live share the same response contract; Live
 * produces a validated SurfaceDraft, then the compiler emits A2UI v0.9.
 */
export async function runAgentTask(
  input: AgentTaskRequest,
  deps: AgentDeps = {},
): Promise<AgentTaskResponse> {
  const startedAt = Date.now();
  const config = deps.config ?? getDeepSeekConfig();
  const runId = randomUUID();
  const surfaceId = `agent-${input.stage}-${runId}`;
  const usage = zeroUsage();
  let repairCount = 0;
  const validationErrors: string[] = [];

  if (input.mode === 'mock') {
    return buildMockResponse(input, config, startedAt);
  }

  if (!deps.provider && !config.apiKey) {
    return errorResponse({
      mode: 'live',
      stage: input.stage,
      surfaceId,
      surfaceEpoch: input.surfaceEpoch,
      runId,
      model: config.model,
      liveConfigured: false,
      latencyMs: Date.now() - startedAt,
      usage,
      repairCount: 0,
      validationErrors: [],
      error: {
        code: 'LIVE_NOT_CONFIGURED',
        message: 'Live mode requires a server-side API key.',
        retryable: false,
      },
    });
  }

  let provider: ChatProvider;
  try {
    provider = deps.provider ?? new DeepSeekProvider(config);
  } catch (error) {
    return errorResponse({
      mode: 'live',
      stage: input.stage,
      surfaceId,
      surfaceEpoch: input.surfaceEpoch,
      runId,
      model: config.model,
      liveConfigured: config.configured,
      latencyMs: Date.now() - startedAt,
      usage,
      repairCount: 0,
      validationErrors: [],
      error: mapError(error),
    });
  }

  const context = buildAgentContext({
    stage: input.stage,
    task: input.task,
    workspace: input.workspace,
    profile: input.profile,
    understanding: input.understanding,
    clarifications: input.clarifications,
    feedback: input.feedback,
    recentActions: [...(deps.recentActions ?? []), ...(input.recentActions ?? [])],
  });
  const system = buildSystemPrompt();
  const user = buildUserPrompt(context);

  let previousOutput = '';
  let lastErrors: string[] = [];

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const messages: ProviderMessage[] =
      attempt === 0
        ? [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ]
        : (() => {
            const repair = buildRepairPrompt(context, previousOutput, lastErrors);
            return [
              { role: 'system', content: `${system}\n\n${repair[0].content}` },
              repair[1],
            ];
          })();

    let result;
    try {
      result = await provider.complete({ messages });
    } catch (error) {
      const mapped = mapError(error);
      return errorResponse({
        mode: 'live',
        stage: input.stage,
        surfaceId,
        surfaceEpoch: input.surfaceEpoch,
        runId,
        model: provider.model,
        liveConfigured: config.configured,
        latencyMs: Date.now() - startedAt,
        usage,
        repairCount,
        validationErrors: lastErrors,
        error: mapped,
      });
    }

    usage.promptTokens += result.usage.promptTokens;
    usage.completionTokens += result.usage.completionTokens;
    usage.totalTokens += result.usage.totalTokens;
    previousOutput = result.content;

    try {
      const parsed = parseDraftJson(result.content);
      const draft: SurfaceDraft = validateDraft(parsed, {
        maxComponents: config.maxComponents,
        maxDepth: config.maxDepth,
      });
      const messagesOut = compileDraft(draft, surfaceId);
      const meta = baseMeta({
        runId,
        mode: 'live',
        model: result.model,
        stage: input.stage,
        viewType: draft.viewType,
        latencyMs: Date.now() - startedAt,
        usage,
        repaired: repairCount > 0,
        repairCount,
        validationErrors: [],
        sourceIds: draft.sourceIds,
        liveConfigured: config.configured,
      });
      logAgentRun({
        runId,
        mode: 'live',
        model: result.model,
        stage: input.stage,
        status: 'success',
        latencyMs: meta.latencyMs,
        usage,
        repaired: meta.repaired,
        repairCount,
        validationErrors: [],
        viewType: draft.viewType,
        componentCount: draft.components.length,
        finishReason: result.finishReason,
      });
      return {
        ok: true,
        mode: 'live',
        stage: input.stage,
        surfaceId,
        surfaceEpoch: input.surfaceEpoch,
        messages: messagesOut,
        meta,
        draft,
      };
    } catch (error) {
      lastErrors = formatDraftIssues(error);
      validationErrors.push(...lastErrors);
      if (attempt === 0) {
        repairCount = 1;
        continue;
      }
      return errorResponse({
        mode: 'live',
        stage: input.stage,
        surfaceId,
        surfaceEpoch: input.surfaceEpoch,
        runId,
        model: result.model,
        liveConfigured: config.configured,
        latencyMs: Date.now() - startedAt,
        usage,
        repairCount,
        validationErrors: lastErrors,
        error: {
          code: lastErrors.some((issue) => issue.includes('Unknown sourceId'))
            ? 'UNKNOWN_SOURCE'
            : lastErrors.length > 0
              ? 'REPAIR_FAILED'
              : 'INVALID_DRAFT',
          message: lastErrors.slice(0, 4).join('; '),
          retryable: true,
        },
      });
    }
  }

  return errorResponse({
    mode: 'live',
    stage: input.stage,
    surfaceId,
    surfaceEpoch: input.surfaceEpoch,
    runId,
    model: provider.model,
    liveConfigured: config.configured,
    latencyMs: Date.now() - startedAt,
    usage,
    repairCount,
    validationErrors,
    error: { code: 'REPAIR_FAILED', message: 'Agent could not produce a valid surface.', retryable: true },
  });
}
