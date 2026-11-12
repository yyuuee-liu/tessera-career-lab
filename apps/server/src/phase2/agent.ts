import { randomUUID } from 'node:crypto';
import {
  STAGE_COMPONENT_BUDGET,
  type AgentRunMeta,
  type AgentTaskError,
  type AgentTaskRequest,
  type AgentTaskResponse,
  type AnalysisDraft,
  type AnalysisResult,
  type AnalysisResponseType,
  type SurfaceDraft,
  type SurfaceDraftViewType,
} from '@tessera/protocol';
import { getDeepSeekConfig, type DeepSeekConfig } from './env';
import { DeepSeekProvider, LLMError, type ChatProvider, type ProviderMessage } from './deepseek';
import { buildAgentContext, type RecentAction } from './context';
import { buildRepairPrompt, buildSystemPrompt, buildUserPrompt } from './prompts';
import {
  DraftError,
  formatDraftIssues,
  parseDraftJson,
  validateAnalysisDraft,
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


function mockAnalysis(input: AgentTaskRequest, runId: string, meta: AgentRunMeta): AnalysisResult {
  return {
    runId,
    taskId: input.taskId ?? runId,
    stage: input.stage,
    responseType: 'visual',
    title: 'Mock - ' + input.stage,
    conclusion: '已根据 Mock 示例数据生成任务界面；这不是职业研究结论。',
    narrative: {
      summary: '当前使用显式 Mock 数据验证工作流。分析只展示示例信息与待确认项，不代表真实职业资料。',
      sections: [
        { heading: 'Mock 边界', body: '职业资料、来源与可操作项均为示例；需要真实数据时应切换到 Live 或导入来源。' },
      ],
      nextSteps: ['继续在当前 Workspace 中操作，或切换到 Live 获取真实模型分析。'],
    },
    facts: [{ statement: '当前 Dataset 为 Mock 示例数据。', sourceIds: ['src-mock-phase1'] }],
    sourceIds: ['src-mock-phase1'],
    basis: {
      usedProfile: [],
      usedUnderstanding: [],
      assumptions: ['当前处于 Mock 模式'],
      unknowns: ['真实职业与薪资数据'],
      sensitivity: ['切换到 Live 或导入真实 JD 后结论可能变化'],
    },
    meta,
  };
}

function baseMeta(input: {
  runId: string;
  mode: 'mock' | 'live';
  model: string;
  stage: AgentTaskRequest['stage'];
  viewType: SurfaceDraftViewType | null;
  responseType?: AnalysisResponseType;
  componentCount?: number;
  componentBudget?: number;
  budgetExceeded?: boolean;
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

  const componentCount = messages.reduce(
    (count, message) => ('updateComponents' in message ? message.updateComponents.components.length : count),
    0,
  );
  const componentBudget = undefined;
  const meta = baseMeta({
    runId,
    mode: 'mock',
    model: 'mock-deterministic',
    stage: input.stage,
    viewType: 'custom',
    responseType: 'visual',
    componentCount,
    componentBudget,
    budgetExceeded: false,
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
    responseType: 'visual',
    componentCount,
    componentBudget,
    budgetExceeded: meta.budgetExceeded,
  });
  return {
    ok: true,
    mode: 'mock',
    stage: input.stage,
    surfaceId,
    surfaceEpoch: input.surfaceEpoch,
    messages,
    meta,
    responseType: 'visual',
    analysis: mockAnalysis(input, runId, meta),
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
      const validated = validateAnalysisDraft(parsed, {
        maxComponents: config.maxComponents,
        maxDepth: config.maxDepth,
      });
      const stageBudget = STAGE_COMPONENT_BUDGET[input.stage];
      const budgetIssue =
        validated.componentCount > stageBudget
          ? `Surface exceeds stage component budget: ${validated.componentCount} > ${stageBudget}`
          : null;
      if (budgetIssue && attempt === 0) {
        lastErrors = [budgetIssue];
        validationErrors.push(budgetIssue);
        repairCount = 1;
        continue;
      }
      const budgetExceeded = Boolean(budgetIssue);
      if (budgetIssue) validationErrors.push(budgetIssue);

      const visualDraft = validated.visualDraft;
      const messagesOut = visualDraft ? compileDraft(visualDraft, surfaceId) : [];
      const viewType = validated.analysis.visual?.viewType ?? null;
      const meta = baseMeta({
        runId,
        mode: 'live',
        model: result.model,
        stage: input.stage,
        viewType,
        responseType: validated.analysis.responseType,
        componentCount: validated.componentCount,
        componentBudget: stageBudget,
        budgetExceeded,
        latencyMs: Date.now() - startedAt,
        usage,
        repaired: repairCount > 0,
        repairCount,
        validationErrors: budgetIssue ? [budgetIssue] : [],
        sourceIds: validated.analysis.sourceIds,
        liveConfigured: config.configured,
      });
      const analysis: AnalysisResult = {
        ...validated.analysis,
        runId,
        taskId: input.taskId ?? runId,
        stage: input.stage,
        visual: visualDraft ?? undefined,
        meta,
        budgetExceeded,
      };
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
        validationErrors: budgetIssue ? [budgetIssue] : [],
        viewType,
        componentCount: validated.componentCount,
        responseType: validated.analysis.responseType,
        componentBudget: stageBudget,
        budgetExceeded,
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
        responseType: validated.analysis.responseType,
        analysis,
        ...(visualDraft ? { draft: visualDraft } : {}),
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
