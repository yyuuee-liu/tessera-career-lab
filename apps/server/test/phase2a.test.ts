import { describe, expect, it } from 'vitest';
import { createInitialWorkspace, type AgentTaskRequest, type AnalysisDraft, type SurfaceDraft } from '@tessera/protocol';
import { createEmptyProfile, mergeProfile } from '@tessera/user-profile';
import { buildAgentContext } from '../src/phase2/context';
import {
  ChatProvider,
  DeepSeekProvider,
  LLMError,
  type ProviderRequest,
  type ProviderResult,
} from '../src/phase2/deepseek';
import type { DeepSeekConfig } from '../src/phase2/env';
import { runAgentTask } from '../src/phase2/agent';
import { validateA2uiMessages } from '../src/phase2/catalog';
import { compileDraft } from '../src/phase2/compiler';
import { parseDraftJson, validateAnalysisDraft, validateDraft } from '../src/phase2/draft';

const CONFIG: DeepSeekConfig = {
  apiKey: 'test-key',
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-flash',
  fallbackModel: 'deepseek-v4-pro',
  timeoutMs: 20_000,
  maxTokens: 4096,
  temperature: 0.3,
  maxComponents: 80,
  maxDepth: 8,
  configured: true,
};

function workspace() {
  const base = createInitialWorkspace('2026-11-11T00:00:00.000Z');
  return {
    ...base,
    selectedRoleIds: ['technical-artist'],
    focusedRoleId: 'technical-artist',
    activeStage: 'explore' as const,
    activeTask: {
      ...base.activeTask,
      narrative: '了解技术美术',
    },
  };
}

function request(mode: 'mock' | 'live' = 'live'): AgentTaskRequest {
  return {
    sessionId: 'test-session',
    mode,
    stage: 'explore',
    task: '了解技术美术',
    workspace: workspace(),
    surfaceEpoch: 0,
  };
}

function validDraft(overrides: Partial<SurfaceDraft> = {}): SurfaceDraft {
  return {
    viewType: 'profile',
    title: '技术美术',
    components: [
      { id: 'root', component: 'Column', children: ['title', 'summary', 'source'] },
      {
        id: 'title',
        component: 'Text',
        text: { path: '/role/displayName' },
        variant: 'h2',
      },
      { id: 'summary', component: 'Text', text: { path: '/role/summary' }, variant: 'body' },
      {
        id: 'source',
        component: 'EvidenceChip',
        label: 'Mock 示例 · 未核实',
        sourceId: 'src-mock-phase1',
        status: 'unverified',
      },
    ],
    dataModel: {
      role: {
        displayName: '技术美术',
        summary: '在美术与工程之间搭建生产管线。',
      },
    },
    sourceIds: ['src-mock-phase1'],
    notes: 'Profile layout for a single-role task.',
    ...overrides,
  };
}

function validAnalysis(overrides: Partial<AnalysisDraft> = {}): AnalysisDraft {
  return {
    responseType: 'visual',
    title: '技术美术分析',
    conclusion: '技术美术需要工具与管线能力，是否继续取决于投入意愿。',
    narrative: {
      summary: '这是一个基于 Mock 示例的分析。',
      sections: [{ heading: '能力', body: '着色器、DCC 与性能分析是核心。' }],
      nextSteps: ['做一个管线小项目验证兴趣。'],
    },
    facts: [{ statement: '技术美术涉及管线与性能工作。', sourceIds: ['src-mock-phase1'] }],
    sourceIds: ['src-mock-phase1'],
    basis: {
      usedProfile: ['品牌设计背景'],
      usedUnderstanding: [],
      assumptions: ['用户愿意投入学习'],
      unknowns: ['真实薪资'],
      sensitivity: ['若不愿补脚本，结论会改变'],
    },
    visual: {
      viewType: 'profile',
      components: [
        { id: 'root', component: 'Column', children: ['title', 'summary', 'source'] },
        { id: 'title', component: 'Text', text: { path: '/role/displayName' }, variant: 'h2' },
        { id: 'summary', component: 'Text', text: { path: '/role/summary' }, variant: 'body' },
        { id: 'source', component: 'EvidenceChip', label: 'Mock', sourceId: 'src-mock-phase1', status: 'unverified' },
      ],
      dataModel: { role: { displayName: '技术美术', summary: '管线与性能。' } },
      notes: '先结论后证据。',
    },
    ...overrides,
  };
}

class StubProvider implements ChatProvider {
  readonly model = 'stub-model';
  calls: ProviderRequest[] = [];
  private readonly replies: Array<string | Error>;

  constructor(replies: Array<string | Error>) {
    this.replies = replies;
  }

  async complete(request: ProviderRequest): Promise<ProviderResult> {
    this.calls.push(request);
    const reply = this.replies.shift();
    if (!reply) throw new Error('No stub reply left');
    if (reply instanceof Error) throw reply;
    return {
      content: reply,
      model: this.model,
      usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
      finishReason: 'stop',
      latencyMs: 10,
    };
  }
}

describe('SurfaceDraft validation and A2UI compilation', () => {
  it('compiles a valid draft and passes the server catalog', () => {
    const draft = validateDraft(validDraft(), { maxComponents: 80, maxDepth: 8 });
    const messages = compileDraft(draft, 'test-surface');
    const validation = validateA2uiMessages(messages);
    expect(validation.ok).toBe(true);
    expect(messages).toHaveLength(3);
    expect(messages[1]).toHaveProperty('updateComponents');
  });

  it('rejects a Draft that passes shape checks but violates the A2UI catalog', () => {
    const draft = validateDraft(
      validDraft({
        components: [{ id: 'root', component: 'Text', text: 'x', variant: 'h9' }],
      }),
      { maxComponents: 80, maxDepth: 8 },
    );
    expect(() => compileDraft(draft, 'invalid-a2ui')).toThrow(/INVALID_A2UI|Invalid|variant/i);
  });

  it('rejects unknown components, actions, bindings, and sources', () => {
    expect(() =>
      validateDraft(
        validDraft({
          components: [{ id: 'root', component: 'NotAComponent' }],
        }),
        { maxComponents: 80, maxDepth: 8 },
      ),
    ).toThrow(/not in the agent catalog/);

    expect(() =>
      validateDraft(
        validDraft({
          components: [
            { id: 'root', component: 'Column', children: ['button'] },
            { id: 'button', component: 'Text', text: 'go' },
            {
              id: 'button-action',
              component: 'Button',
              child: 'button',
              action: { event: { name: 'delete_everything' } },
            },
          ],
        }),
        { maxComponents: 80, maxDepth: 8 },
      ),
    ).toThrow(/not in the server whitelist/);

    expect(() =>
      validateDraft(
        validDraft({
          components: [{ id: 'root', component: 'Text', text: { path: '/missing' } }],
        }),
        { maxComponents: 80, maxDepth: 8 },
      ),
    ).toThrow(/Data binding path does not exist/);

    expect(() =>
      validateDraft(validDraft({ sourceIds: ['src-unknown'] }), {
        maxComponents: 80,
        maxDepth: 8,
      }),
    ).toThrow(/Unknown sourceId/);
  });

  it('rejects unsafe markup and duplicate ids', () => {
    expect(() =>
      validateDraft(
        validDraft({ components: [{ id: 'root', component: 'Text', text: '<script>alert(1)</script>' }] }),
        { maxComponents: 80, maxDepth: 8 },
      ),
    ).toThrow(/Unsafe string content/);

    expect(() =>
      validateDraft(
        validDraft({
          components: [
            { id: 'root', component: 'Text', text: 'a' },
            { id: 'root', component: 'Text', text: 'b' },
          ],
        }),
        { maxComponents: 80, maxDepth: 8 },
      ),
    ).toThrow(/Duplicate component id/);
  });

  it('rejects salary claims and unsupported numeric career claims', () => {
    expect(() =>
      validateDraft(
        validDraft({
          components: [{ id: 'root', component: 'Text', text: '该岗位月薪约 30k' }],
        }),
        { maxComponents: 80, maxDepth: 8 },
      ),
    ).toThrow(/Salary claim is not allowed/);
  });

  it('enforces component count and depth limits', () => {
    const many = Array.from({ length: 12 }, (_, index) => ({
      id: index === 0 ? 'root' : `item-${index}`,
      component: 'Text',
      text: `item ${index}`,
    }));
    expect(() => validateDraft(validDraft({ components: many }), { maxComponents: 10, maxDepth: 8 })).toThrow(
      /Too many components/,
    );

    expect(() =>
      validateDraft(
        validDraft({
          components: [
            { id: 'root', component: 'Column', children: ['a'] },
            { id: 'a', component: 'Column', children: ['b'] },
            { id: 'b', component: 'Column', children: ['c'] },
            { id: 'c', component: 'Text', text: 'deep' },
          ],
        }),
        { maxComponents: 80, maxDepth: 2 },
      ),
    ).toThrow(/too deep/);
  });

  it('allows a factual statement that there are zero salary observations', () => {
    expect(() =>
      validateDraft(
        validDraft({
          components: [{ id: 'root', component: 'Text', text: '薪资观察数据：0 条，暂无资料。' }],
        }),
        { maxComponents: 80, maxDepth: 8 },
      ),
    ).not.toThrow();
  });

  it('parses fenced JSON but rejects empty output', () => {
    expect(parseDraftJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => parseDraftJson('   ')).toThrow(/empty JSON/);
  });
});

describe('R1 understanding context', () => {
  it('excludes rejected hypotheses and carries clarified answers and feedback', () => {
    const profile = mergeProfile(createEmptyProfile(), {
      currentStage: 'career-changer',
      background: { currentRole: '品牌设计师', experienceAreas: ['品牌设计'], skills: ['Figma'] },
      goals: { directions: ['AI 产品经理'], targetRoleIds: [], uncertain: false },
      location: { cities: ['上海'], remote: false },
    });
    const understanding = {
      schemaVersion: 1 as const,
      updatedAt: '2026-11-12T00:00:00.000Z',
      items: [
        {
          id: 'u-old',
          dimension: 'values' as const,
          statement: '更偏好 UX 设计',
          status: 'rejected' as const,
          source: 'ai_inference' as const,
          sourceRefs: ['turn-1'],
          impact: 'high' as const,
          createdAt: '2026-11-12T00:00:00.000Z',
          updatedAt: '2026-11-12T00:00:00.000Z',
        },
        {
          id: 'u-new',
          dimension: 'goals' as const,
          statement: '希望转 AI 产品经理',
          status: 'confirmed' as const,
          source: 'user' as const,
          sourceRefs: [],
          impact: 'high' as const,
          createdAt: '2026-11-12T00:00:00.000Z',
          updatedAt: '2026-11-12T00:00:00.000Z',
        },
      ],
    };
    const context = buildAgentContext({
      stage: 'explore',
      task: '结合最新目标判断',
      workspace: createInitialWorkspace('2026-11-12T00:00:00.000Z'),
      profile,
      understanding,
      clarifications: [
        {
          questionId: 'goal-direction',
          question: '方向？',
          dimension: 'goals',
          type: 'single',
          value: 'ai-pm',
          skipped: false,
          why: '目标影响判断',
          impact: '影响候选',
        },
      ],
      feedback: [{ verdict: 'disagree', reason: '不是 UX', at: '2026-11-12T00:00:00.000Z' }],
    });
    expect(context.understanding.map((item) => item.id)).toEqual(['u-new']);
    expect(context.profile?.goals.directions).toEqual(['AI 产品经理']);
    expect(context.clarifications[0].value).toBe('ai-pm');
    expect(context.feedback[0].verdict).toBe('disagree');
  });
});

describe('R2 AnalysisResult', () => {
  it('returns a narrative-only answer without A2UI messages', async () => {
    const answer: AnalysisDraft = validAnalysis({ responseType: 'answer', visual: undefined });
    const provider = new StubProvider([JSON.stringify(answer)]);
    const response = await runAgentTask(request(), { provider, config: CONFIG });
    expect(response.ok).toBe(true);
    expect(response.responseType).toBe('answer');
    expect(response.messages).toHaveLength(0);
    expect(response.analysis?.narrative.summary).toContain('Mock');
    expect(response.meta.componentCount).toBe(0);
  });

  it('repairs an over-budget visual analysis once and preserves evidence', async () => {
    const components = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        id: index === 0 ? 'root' : `item-${index}`,
        component: 'Text',
        text: `item ${index}`,
      }));
    const over = validAnalysis();
    over.visual = { viewType: 'profile', components: components(30), dataModel: {}, notes: 'over budget' };
    const fits = validAnalysis();
    fits.visual = { viewType: 'profile', components: components(24), dataModel: {}, notes: 'fits budget' };
    const provider = new StubProvider([JSON.stringify(over), JSON.stringify(fits)]);
    const response = await runAgentTask(request(), { provider, config: CONFIG });
    expect(response.ok).toBe(true);
    expect(response.meta.repaired).toBe(true);
    expect(response.meta.repairCount).toBe(1);
    expect(response.meta.componentCount).toBe(24);
    expect(response.meta.componentBudget).toBe(28);
    expect(response.meta.budgetExceeded).toBe(false);
    expect(response.analysis?.visual?.sourceIds).toContain('src-mock-phase1');
  });

  it('accepts over-budget output after one repair with an explicit warning, not evidence deletion', async () => {
    const components = Array.from({ length: 30 }, (_, index) => ({
      id: index === 0 ? 'root' : `item-${index}`,
      component: 'Text',
      text: `item ${index}`,
    }));
    const over = validAnalysis();
    over.visual = { viewType: 'profile', components, dataModel: {}, notes: 'still over budget' };
    const provider = new StubProvider([JSON.stringify(over), JSON.stringify(over)]);
    const response = await runAgentTask(request(), { provider, config: CONFIG });
    expect(response.ok).toBe(true);
    expect(response.meta.repaired).toBe(true);
    expect(response.meta.componentCount).toBe(30);
    expect(response.meta.budgetExceeded).toBe(true);
    expect(response.meta.validationErrors.join(' ')).toContain('component budget');
  });
});

describe('DeepSeek provider request contract', () => {
  it('sends non-thinking JSON Output to the official endpoint and reads usage', async () => {
    let captured: { url: string; init: RequestInit } | null = null;
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      captured = { url: String(url), init: init ?? {} };
      return new Response(
        JSON.stringify({
          model: 'deepseek-flash',
          choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch;

    const provider = new DeepSeekProvider(CONFIG, fakeFetch);
    const result = await provider.complete({
      messages: [
        { role: 'system', content: 'Return json.' },
        { role: 'user', content: 'json please' },
      ],
    });

    expect(result.content).toBe('{"ok":true}');
    expect(result.usage.totalTokens).toBe(18);
    expect(captured?.url).toBe('https://api.deepseek.com/chat/completions');
    const headers = new Headers(captured?.init.headers);
    expect(headers.get('authorization')).toBe('Bearer test-key');
    const body = JSON.parse(String(captured?.init.body));
    expect(body.model).toBe('deepseek-flash');
    expect(body.stream).toBe(false);
    expect(body.thinking).toEqual({ type: 'disabled' });
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.max_tokens).toBe(4096);
    expect(body.temperature).toBe(0.3);
  });

  it('maps empty JSON content, HTTP errors, and network errors', async () => {
    const emptyProvider = new DeepSeekProvider(
      CONFIG,
      (async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: '   ' } }] }), {
          status: 200,
        })) as typeof fetch,
    );
    await expect(emptyProvider.complete({ messages: [] })).rejects.toMatchObject({
      code: 'LLM_EMPTY_CONTENT',
    });

    const httpProvider = new DeepSeekProvider(
      CONFIG,
      (async () => new Response('upstream failure', { status: 500 })) as typeof fetch,
    );
    await expect(httpProvider.complete({ messages: [] })).rejects.toMatchObject({
      code: 'LLM_HTTP_ERROR',
      status: 500,
    });

    const networkProvider = new DeepSeekProvider(
      CONFIG,
      (async () => {
        throw new TypeError('fetch failed');
      }) as typeof fetch,
    );
    await expect(networkProvider.complete({ messages: [] })).rejects.toMatchObject({
      code: 'LLM_NETWORK_ERROR',
    });
  });
});

describe('Phase 2A agent pipeline', () => {
  it('returns mock without calling a provider', async () => {
    const provider = new StubProvider(['should not be called']);
    const response = await runAgentTask(request('mock'), { provider, config: CONFIG });
    expect(response.ok).toBe(true);
    expect(response.mode).toBe('mock');
    expect(provider.calls).toHaveLength(0);
    expect(response.meta.model).toBe('mock-deterministic');
    expect(response.messages.length).toBe(3);
  });

  it('runs a live request and reports usage/latency/repair metadata', async () => {
    const provider = new StubProvider([JSON.stringify(validDraft())]);
    const response = await runAgentTask(request(), { provider, config: CONFIG });
    expect(response.ok).toBe(true);
    expect(response.mode).toBe('live');
    expect(response.meta.repaired).toBe(false);
    expect(response.meta.usage.totalTokens).toBe(150);
    expect(response.meta.sourceIds).toContain('src-mock-phase1');
    expect(response.meta.viewType).toBe('profile');
    expect(provider.calls).toHaveLength(1);
  });

  it('repairs invalid JSON once and succeeds', async () => {
    const provider = new StubProvider(['not json', JSON.stringify(validDraft())]);
    const response = await runAgentTask(request(), { provider, config: CONFIG });
    expect(response.ok).toBe(true);
    expect(response.meta.repaired).toBe(true);
    expect(response.meta.repairCount).toBe(1);
    expect(provider.calls).toHaveLength(2);
    expect(provider.calls[1].messages[1].content).toContain('VALIDATION ERRORS');
  });

  it('repairs an invalid component structure once', async () => {
    const invalid = JSON.stringify(
      validDraft({
        components: [{ id: 'root', component: 'UnknownWidget', children: [] }],
      }),
    );
    const provider = new StubProvider([invalid, JSON.stringify(validDraft())]);
    const response = await runAgentTask(request(), { provider, config: CONFIG });
    expect(response.ok).toBe(true);
    expect(response.meta.repairCount).toBe(1);
    expect(response.meta.repaired).toBe(true);
  });

  it('does not leak the API key into the response', async () => {
    const provider = new StubProvider([JSON.stringify(validDraft())]);
    const response = await runAgentTask(request(), { provider, config: CONFIG });
    expect(JSON.stringify(response)).not.toContain('test-key');
  });

  it('fails explicitly after a failed repair', async () => {
    const provider = new StubProvider(['{"viewType":"profile"}', '{"viewType":"profile"}']);
    const response = await runAgentTask(request(), { provider, config: CONFIG });
    expect(response.ok).toBe(false);
    expect(response.error?.code).toBe('REPAIR_FAILED');
    expect(response.messages).toEqual([]);
    expect(response.meta.repairCount).toBe(1);
    expect(provider.calls).toHaveLength(2);
  });

  it('maps timeout and network errors without pretending success', async () => {
    const timeoutProvider = new StubProvider([new LLMError('LLM_TIMEOUT', 'timed out', { retryable: true })]);
    const timeout = await runAgentTask(request(), { provider: timeoutProvider, config: CONFIG });
    expect(timeout.ok).toBe(false);
    expect(timeout.error?.code).toBe('LLM_TIMEOUT');
    expect(timeout.messages).toEqual([]);

    const networkProvider = new StubProvider([
      new LLMError('LLM_NETWORK_ERROR', 'connection refused', { retryable: true }),
    ]);
    const network = await runAgentTask(request(), { provider: networkProvider, config: CONFIG });
    expect(network.ok).toBe(false);
    expect(network.error?.code).toBe('LLM_NETWORK_ERROR');
  });

  it('returns LIVE_NOT_CONFIGURED when no key or provider is available', async () => {
    const config = { ...CONFIG, apiKey: null, configured: false };
    const response = await runAgentTask(request(), { config });
    expect(response.ok).toBe(false);
    expect(response.error?.code).toBe('LIVE_NOT_CONFIGURED');
    expect(response.meta.liveConfigured).toBe(false);
  });
});
