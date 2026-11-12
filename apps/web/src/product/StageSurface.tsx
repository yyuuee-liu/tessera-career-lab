import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MessageProcessor,
  type ActionPayload,
  type SurfaceModel,
} from '@a2ui/web_core/v0_9';
import {
  A2uiSurface,
  MarkdownComponentContext,
  type ReactCatalogComponent,
} from '@a2ui/react/v0_9';
import type {
  AnalysisBasis,
  AnalysisResult,
  AgentRunMeta,
  A2uiMessage,
  StageId,
} from '@tessera/protocol';
import { stageFingerprint } from '@tessera/protocol';
import {
  startSurfaceSync,
  type SurfaceBinding,
  type SurfaceSyncHandle,
  type WorkspaceStore,
} from '@tessera/workspace-state';
import type {
  AnalysisFeedback,
  ClarificationAnswer,
  ClarificationQuestion,
  ClarificationRecord,
} from '@tessera/user-understanding';
import { tesseraCatalog } from '../a2ui/catalog';
import { AgentRequestError, requestAgentTask } from '../lib/api';
import { useWorkspace } from './workspace-context';
import { useProfile } from './ProfileProvider';
import { useUnderstanding } from './UnderstandingProvider';
import { buildClarifyQuestions, clarificationKey } from './clarify';

interface StageSurfaceProps {
  stage: StageId;
  surfaceEpoch: number;
  surfaceKey: string;
  onAction(action: ActionPayload, surfaceEpoch: number): void;
  onBuilt?(stage: StageId, fingerprint: string): void;
}

interface SurfaceRuntime {
  processor: MessageProcessor<ReactCatalogComponent>;
  surface: SurfaceModel<ReactCatalogComponent>;
  stage: StageId;
  meta: AgentRunMeta;
  analysis?: AnalysisResult;
}

interface LastGood {
  stage: StageId;
  messages: A2uiMessage[];
  meta: AgentRunMeta;
  analysis?: AnalysisResult;
}

interface SurfaceError {
  message: string;
  code: string;
  retryable: boolean;
}

const now = () => new Date().toISOString();

const VIEW_LABELS: Record<string, string> = {
  profile: '职业画像',
  skill_comparison: '技能比较',
  overlap: '共同与差异',
  condition_decision: '条件决策',
  agent_summary: '行动建议',
  compare: '比较视图',
  decision: '决策视图',
  preparation: '准备清单',
  guidance: '行动建议',
  custom: '任务界面',
};

function bindingsFor(stage: StageId, store: WorkspaceStore): SurfaceBinding[] {
  const workspace = store.getState().workspace;
  if (stage === 'decide') {
    const keys = ['region', 'workStyle', 'contentFocus', 'learningInvestment', 'incomeImportance'] as const;
    return keys.map((key) => ({
      path: `/preferences/${key}`,
      read: (current) => current.preferences[key],
      write: (current, value) =>
        typeof value === 'string' && current.preferences[key] !== value
          ? { ...current, preferences: { ...current.preferences, [key]: value }, updatedAt: now() }
          : current,
    }));
  }
  if (stage === 'prepare') {
    const targetRoleId = workspace.targetRoleId;
    return workspace.preparationItems
      .filter((item) => !targetRoleId || item.roleId === targetRoleId)
      .map((item) => ({
        path: `/checklist/${item.id}/done`,
        read: (current) => current.preparationItems.find((entry) => entry.id === item.id)?.done ?? false,
        write: (current, value) =>
          typeof value === 'boolean'
            ? {
                ...current,
                preparationItems: current.preparationItems.map((entry) =>
                  entry.id === item.id ? { ...entry, done: value } : entry,
                ),
                updatedAt: now(),
              }
            : current,
      }));
  }
  return [];
}

function PlainMarkdown({ markdown }: { markdown: string }) {
  return <span style={{ whiteSpace: 'pre-line' }}>{markdown}</span>;
}

function AgentMeta({ meta }: { meta: AgentRunMeta }) {
  return (
    <div className="tl-agent-meta" data-testid="agent-meta">
      <span className={`tl-agent-mode tl-agent-mode--${meta.mode}`}>{meta.mode === 'mock' ? 'MOCK' : 'LIVE'}</span>
      <span>{meta.model}</span>
      <span>{meta.latencyMs} ms</span>
      {meta.mode === 'live' ? <span>{meta.usage.totalTokens} tokens</span> : null}
      {meta.responseType !== 'answer' && meta.componentCount != null ? <span>{meta.componentCount} 组件</span> : null}
      {meta.responseType !== 'answer' && meta.componentBudget != null ? <span>预算 {meta.componentBudget}</span> : null}
      {meta.repaired ? <span className="tl-agent-repaired">repaired ×{meta.repairCount}</span> : null}
      {meta.viewType ? <span>view: {meta.viewType}</span> : null}
      {meta.responseType ? <span>{meta.responseType === 'answer' ? '直接回答' : '可视化'}</span> : null}
    </div>
  );
}

function NarrativeView({ analysis, onSwitchVisual }: { analysis: AnalysisResult; onSwitchVisual?: () => void }) {
  return (
    <div className="tl-narrative-view" data-testid="analysis-narrative">
      <div className="tl-narrative-heading">
        <p className="tl-kicker">AI 解读 · {analysis.responseType === 'answer' ? '直接回答' : '分析解读'}</p>
        <h2>{analysis.title}</h2>
        <p className="tl-narrative-conclusion">{analysis.conclusion}</p>
      </div>
      <p className="tl-narrative-summary">{analysis.narrative.summary}</p>
      {analysis.narrative.sections.map((section) => (
        <section key={section.heading} className="tl-narrative-section">
          <h3>{section.heading}</h3>
          <p>{section.body}</p>
        </section>
      ))}
      {analysis.facts.length > 0 ? (
        <section className="tl-narrative-section">
          <h3>依据</h3>
          <ul className="tl-fact-list">
            {analysis.facts.map((fact) => (
              <li key={fact.statement}>
                <span>{fact.statement}</span>
                {fact.sourceIds.map((sourceId) => (
                  <code key={sourceId}>{sourceId}</code>
                ))}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {analysis.narrative.nextSteps.length > 0 ? (
        <section className="tl-narrative-section">
          <h3>下一步</h3>
          <ul>
            {analysis.narrative.nextSteps.map((step) => <li key={step}>{step}</li>)}
          </ul>
        </section>
      ) : null}
      {onSwitchVisual ? (
        <button type="button" className="tl-button tl-button--quiet" onClick={onSwitchVisual}>
          用可视化查看 →
        </button>
      ) : null}
    </div>
  );
}

function WhyPanel({
  analysis,
  meta,
  onFeedback,
  feedbackSent,
}: {
  analysis: AnalysisResult;
  meta: AgentRunMeta;
  onFeedback(verdict: AnalysisFeedback['verdict'], reason: string): void;
  feedbackSent: boolean;
}) {
  const [verdict, setVerdict] = useState<AnalysisFeedback['verdict'] | null>(null);
  const [reason, setReason] = useState('');
  const basis: AnalysisBasis = analysis.basis;

  return (
    <details className="tl-why-panel">
      <summary>为什么这样建议 · 使用了哪些信息</summary>
      <p>{analysis.visual?.notes || analysis.conclusion}</p>
      {basis.usedProfile.length ? <p>使用 Profile：{basis.usedProfile.join('、')}</p> : null}
      {basis.usedUnderstanding.length ? <p>使用理解：{basis.usedUnderstanding.join('、')}</p> : null}
      {basis.assumptions.length ? <p>假设：{basis.assumptions.join('；')}</p> : null}
      {basis.unknowns.length ? <p>仍需确认：{basis.unknowns.join('；')}</p> : null}
      {basis.sensitivity.length ? <p>什么会改变结论：{basis.sensitivity.join('；')}</p> : null}
      <div className="tl-why-basis">
        <span>{meta.mode === 'live' ? 'LIVE' : 'MOCK'}</span>
        <span>{meta.model}</span>
        <span>{meta.latencyMs} ms</span>
        <span>{meta.usage.totalTokens} tokens</span>
        {meta.componentBudget ? <span>{meta.componentCount}/{meta.componentBudget} 组件</span> : null}
      </div>
      {feedbackSent ? (
        <p className="tl-saved-note">反馈已记录，会进入下一次分析上下文。</p>
      ) : (
        <>
          <div className="tl-feedback-row">
            {(['agree', 'partial', 'disagree'] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={verdict === value ? 'is-selected' : ''}
                onClick={() => setVerdict(value)}
              >
                {value === 'agree' ? '同意' : value === 'partial' ? '部分同意' : '不同意'}
              </button>
            ))}
          </div>
          {verdict ? (
            <div style={{ marginTop: '0.4rem' }}>
              <textarea
                className="tl-feedback-input"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder={verdict === 'agree' ? '可选：最有用的一点' : '可选：哪里不对 / 你的修正'}
              />
              <div className="tl-inline-actions" style={{ marginTop: '0.35rem' }}>
                <button type="button" className="tl-button tl-button--quiet" onClick={() => onFeedback(verdict, reason.trim())}>
                  提交反馈
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </details>
  );
}

function ClarifyCard({
  questions,
  onSubmit,
  onSkip,
}: {
  questions: ClarificationQuestion[];
  onSubmit(answers: ClarificationAnswer[]): void;
  onSkip(): void;
}) {
  const [values, setValues] = useState<Record<string, string | string[] | number>>({});

  function answerFor(question: ClarificationQuestion): ClarificationAnswer {
    const raw = values[question.id];
    return {
      questionId: question.id,
      question: question.prompt,
      dimension: question.dimension,
      type: question.type,
      value: raw ?? (question.type === 'multi' ? [] : question.type === 'slider' ? question.min ?? 1 : ''),
      skipped: false,
      why: question.why,
      impact: question.impact,
    };
  }

  return (
    <div className="tl-clarify-card" data-testid="clarify-card">
      <p className="tl-kicker">Agent 需要确认 {questions.length} 件事</p>
      <h3>先问会改变判断的问题</h3>
      <p>不确认也可以；跳过后 Agent 会按现有信息分析，并明确标出假设。</p>
      {questions.map((question) => (
        <div key={question.id} className="tl-clarify-question">
          <strong>{question.prompt}</strong>
          <p className="tl-clarify-why">{question.why} <em>影响：{question.impact}</em></p>
          {question.type === 'single' || question.type === 'multi' ? (
            <div className="tl-clarify-options">
              {(question.options ?? []).map((option) => {
                const selected =
                  question.type === 'multi'
                    ? Array.isArray(values[question.id]) && (values[question.id] as string[]).includes(option.value)
                    : values[question.id] === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    className={`tl-option ${selected ? 'is-selected' : ''}`}
                    onClick={() =>
                      setValues((current) => {
                        if (question.type === 'single') return { ...current, [question.id]: option.value };
                        const existing = Array.isArray(current[question.id]) ? (current[question.id] as string[]) : [];
                        return {
                          ...current,
                          [question.id]: existing.includes(option.value)
                            ? existing.filter((value) => value !== option.value)
                            : [...existing, option.value],
                        };
                      })
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          ) : null}
          {question.type === 'slider' ? (
            <div>
              <input
                className="tl-clarify-range"
                type="range"
                min={question.min ?? 1}
                max={question.max ?? 20}
                step={question.step ?? 1}
                value={typeof values[question.id] === 'number' ? (values[question.id] as number) : question.min ?? 1}
                onChange={(event) => setValues((current) => ({ ...current, [question.id]: Number(event.target.value) }))}
              />
              <p className="tl-meta-note">
                {typeof values[question.id] === 'number' ? values[question.id] : question.min ?? 1} 小时 / 周
              </p>
            </div>
          ) : null}
          {question.type === 'text' ? (
            <input
              className="tl-feedback-input"
              value={typeof values[question.id] === 'string' ? (values[question.id] as string) : ''}
              onChange={(event) => setValues((current) => ({ ...current, [question.id]: event.target.value }))}
              placeholder="简短回答，可跳过"
            />
          ) : null}
        </div>
      ))}
      <div className="tl-clarify-footer">
        <button type="button" className="tl-text-button" onClick={onSkip}>
          先按现有信息分析
        </button>
        <button type="button" className="tl-button tl-button--dark" onClick={() => onSubmit(questions.map(answerFor))}>
          带着这些信息分析
        </button>
      </div>
    </div>
  );
}

export function StageSurface({ stage, surfaceEpoch, surfaceKey, onAction, onBuilt }: StageSurfaceProps) {
  const {
    sessionId,
    store,
    workspace,
    mode,
    setMode,
    liveConfigured,
    appendConversation,
    conversation,
    clarifications,
    recordClarification,
    seedComposer,
  } = useWorkspace();
  const { profile } = useProfile();
  const { understanding, addSuggestions } = useUnderstanding();
  const [runtime, setRuntime] = useState<SurfaceRuntime | null>(null);
  const [answer, setAnswer] = useState<AnalysisResult | null>(null);
  const [viewMode, setViewMode] = useState<'visual' | 'narrative'>('visual');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<SurfaceError | null>(null);
  const [retry, setRetry] = useState(0);
  const [clarification, setClarification] = useState<{ key: string; questions: ClarificationQuestion[] } | null>(null);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [suggestionsAdded, setSuggestionsAdded] = useState(0);
  const actionRef = useRef(onAction);
  const builtRef = useRef(onBuilt);
  const lastGoodRef = useRef<LastGood | null>(null);
  const syncRef = useRef<SurfaceSyncHandle | null>(null);
  const profileRef = useRef(profile);
  const understandingRef = useRef(understanding);
  const feedbackRef = useRef<AnalysisFeedback[]>([]);
  profileRef.current = profile;
  understandingRef.current = understanding;
  feedbackRef.current = conversation.events
    .filter((event) => event.meta?.feedback)
    .slice(-3)
    .map((event) => ({
      verdict: event.meta?.feedback as AnalysisFeedback['verdict'],
      reason: typeof event.meta?.reason === 'string' ? event.meta.reason : undefined,
      targetGenerationId: typeof event.meta?.targetGenerationId === 'string' ? event.meta.targetGenerationId : undefined,
      at: event.at,
    }));

  actionRef.current = onAction;
  builtRef.current = onBuilt;

  useEffect(() => {
    setFeedbackSent(false);
  }, [runtime?.meta.runId, answer?.meta.runId]);

  const makeProcessor = useCallback(
    (messages: A2uiMessage[], epoch: number, errors: unknown[]) => {
      const processor = new MessageProcessor<ReactCatalogComponent>(
        [tesseraCatalog],
        (action) => actionRef.current(action, epoch),
        {
          version: 'v0.9',
          reportErrorsOnly: true,
          errorHandler: (processingError) => {
            errors.push(processingError);
            console.error('[a2ui] stage processing error', processingError);
          },
        },
      );
      processor.processMessages(messages);
      if (errors.length > 0) {
        processor.dispose();
        throw new Error('A2UI 消息未通过 renderer 校验，已保留安全回退。');
      }
      const surface = [...processor.model.surfacesMap.values()][0];
      if (!surface) {
        processor.dispose();
        throw new Error('Agent 没有创建可渲染的 surface。');
      }
      return { processor, surface };
    },
    [],
  );

  useEffect(() => {
    if (!sessionId || !store || !workspace) return;
    let cancelled = false;
    let processor: MessageProcessor<ReactCatalogComponent> | null = null;

    const snapshot = store.getState().workspace;
    const taskId = conversation.taskId;
    const waitingForNewTask =
      snapshot.activeTask.intent === 'new_task' &&
      snapshot.activeTask.narrative.startsWith('新任务：');
    if (waitingForNewTask) {
      setClarification(null);
      setRuntime(null);
      setAnswer(null);
      setLoading(false);
      setError(null);
      return () => {
        cancelled = true;
      };
    }

    const key = clarificationKey(taskId, stage);
    const existing = clarifications[key];

    if (!existing) {
      const questions = buildClarifyQuestions({
        task: snapshot.activeTask.narrative,
        stage,
        profile: profileRef.current,
        understanding: understandingRef.current,
        workspace: snapshot,
      });
      if (questions.length > 0) {
        setClarification({ key, questions });
        setRuntime(null);
        setAnswer(null);
        setLoading(false);
        setError(null);
        return () => {
          cancelled = true;
        };
      }
    }

    setClarification(null);
    setLoading(true);
    setError(null);
    setAnswer(null);
    setRuntime((current) => (current?.stage === stage ? current : null));

    const fingerprint = stageFingerprint(snapshot, stage);
    const epoch = surfaceEpoch;
    const prior = lastGoodRef.current?.stage === stage ? lastGoodRef.current : null;

    requestAgentTask({
      sessionId,
      taskId,
      mode,
      stage,
      task: snapshot.activeTask.narrative,
      workspace: snapshot,
      profile: profileRef.current,
      understanding: understandingRef.current,
      clarifications: existing?.answers ?? [],
      feedback: feedbackRef.current,
      surfaceEpoch: epoch,
    })
      .then((response) => {
        if (cancelled) return;
        if (response.surfaceEpoch !== epoch) return;
        if (response.mode !== mode) {
          throw new Error(`Agent mode mismatch: requested ${mode}, received ${response.mode}.`);
        }

        const analysis = response.analysis;
        const responseType = response.responseType ?? (response.messages.length ? 'visual' : 'answer');
        const suggestions = analysis?.understandingSuggestions ?? response.draft?.understandingSuggestions ?? [];
        if (suggestions.length > 0) {
          addSuggestions(suggestions, [taskId, response.meta.runId]);
          setSuggestionsAdded(suggestions.length);
        }

        if (responseType === 'answer' || response.messages.length === 0) {
          setLoading(false);
          setAnswer(analysis ?? null);
          appendConversation({
            role: 'agent',
            kind: 'answer',
            text: analysis?.conclusion ?? 'Agent 直接回答了这个问题。',
            meta: {
              runId: response.meta.runId,
              mode: response.meta.mode,
              model: response.meta.model,
              latencyMs: response.meta.latencyMs,
              totalTokens: response.meta.usage.totalTokens,
              basis: analysis?.basis ?? null,
            },
          });
          return;
        }

        const created = makeProcessor(response.messages, epoch, []);
        processor = created.processor;
        setRuntime({
          processor: created.processor,
          surface: created.surface,
          stage,
          meta: response.meta,
          analysis,
        });
        lastGoodRef.current = {
          stage,
          messages: response.messages,
          meta: response.meta,
          analysis,
        };
        setAnswer(null);
        setViewMode('visual');
        setLoading(false);
        builtRef.current?.(stage, fingerprint);

        const componentCount = response.messages.reduce(
          (count, message) =>
            'updateComponents' in message ? count + message.updateComponents.components.length : count,
          0,
        );
        const notes = analysis?.visual?.notes;
        appendConversation({
          role: 'agent',
          kind: 'generation',
          text: notes || analysis?.conclusion || `已生成${VIEW_LABELS[response.meta.viewType ?? ''] ?? '任务界面'}。`,
          meta: {
            runId: response.meta.runId,
            mode: response.meta.mode,
            model: response.meta.model,
            viewType: response.meta.viewType,
            responseType,
            componentCount,
            componentBudget: response.meta.componentBudget,
            budgetExceeded: response.meta.budgetExceeded,
            sourceIds: analysis?.sourceIds ?? response.meta.sourceIds,
            latencyMs: response.meta.latencyMs,
            totalTokens: response.meta.usage.totalTokens,
            repaired: response.meta.repaired,
            repairCount: response.meta.repairCount,
            notes: notes ?? null,
            basis: analysis?.basis ?? null,
            suggestions: suggestions.map((item) => item.statement),
          },
        });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        processor?.dispose();
        setLoading(false);
        const requestError = cause instanceof AgentRequestError ? cause : null;
        setError({
          message: cause instanceof Error ? cause.message : String(cause),
          code: requestError?.code ?? 'GENERATION_FAILED',
          retryable: requestError?.retryable ?? true,
        });
        if (prior) {
          try {
            const restored = makeProcessor(prior.messages, epoch, []);
            processor = restored.processor;
            setRuntime({
              processor: restored.processor,
              surface: restored.surface,
              stage,
              meta: prior.meta,
              analysis: prior.analysis,
            });
          } catch {
            setRuntime(null);
          }
        }
      });

    return () => {
      cancelled = true;
      syncRef.current?.dispose();
      syncRef.current = null;
      processor?.dispose();
    };
  }, [
    sessionId,
    stage,
    surfaceEpoch,
    surfaceKey,
    mode,
    store,
    retry,
    workspace === null,
    makeProcessor,
    appendConversation,
    addSuggestions,
    clarifications,
    conversation.taskId,
  ]);

  useEffect(() => {
    if (!runtime || !store) return;
    const bindings = bindingsFor(stage, store);
    if (bindings.length === 0) return;

    const sync = startSurfaceSync({
      store,
      surfaceId: runtime.surface.id,
      dataModel: runtime.surface.dataModel,
      bindings,
      onEvent: (event) => {
        if (event.direction === 'from-surface') console.debug('[a2ui sync]', event.path);
      },
    });
    sync.start();
    syncRef.current = sync;
    return () => {
      sync.dispose();
      if (syncRef.current === sync) syncRef.current = null;
    };
  }, [runtime, stage, store]);

  function submitClarification(answers: ClarificationAnswer[], skipped: boolean) {
    if (!clarification || !sessionId) return;
    const record: ClarificationRecord = {
      stage,
      taskId: conversation.taskId,
      questions: clarification.questions,
      answers,
      skipped,
      createdAt: now(),
    };
    recordClarification(record);
    setClarification(null);
  }

  function submitFeedback(verdict: AnalysisFeedback['verdict'], reason: string) {
    const target = runtime?.meta.runId ?? answer?.runId;
    if (!target) return;
    appendConversation({
      role: 'user',
      kind: 'message',
      text: `我对上一轮分析${verdict === 'agree' ? '同意' : verdict === 'partial' ? '部分同意' : '不同意'}${reason ? `：${reason}` : ''}`,
      meta: { feedback: verdict, reason, targetGenerationId: target },
    });
    setFeedbackSent(true);
  }

  if (
    workspace?.activeTask.intent === 'new_task' &&
    workspace.activeTask.narrative.startsWith('新任务：') &&
    !runtime
  ) {
    return (
      <div className="tl-surface-card tl-new-task-card">
        <p className="tl-kicker">New task</p>
        <h3>新任务等待你的输入</h3>
        <p>职业、比较集合和偏好都已保留。用上方 Agent 输入开始新的探索。</p>
      </div>
    );
  }

  if (clarification) {
    return (
      <ClarifyCard
        questions={clarification.questions}
        onSubmit={(answers) => submitClarification(answers, false)}
        onSkip={() => submitClarification([], true)}
      />
    );
  }

  if (loading && !runtime && !answer) {
    return (
      <div className="tl-surface-card tl-surface-skeleton" aria-busy="true">
        <div className="tl-skeleton-line tl-skeleton-line--lg" />
        <div className="tl-skeleton-line" />
        <div className="tl-skeleton-grid">
          <div className="tl-skeleton-block" />
          <div className="tl-skeleton-block" />
        </div>
        <p className="tl-agent-loading-text">{mode === 'live' ? 'Live Agent 正在生成分析…' : '正在加载界面…'}</p>
      </div>
    );
  }

  if (!runtime && error) {
    return (
      <div className="tl-surface-card tl-fallback">
        <p className="tl-kicker">Agent 生成失败</p>
        <h3>{error.code === 'LIVE_NOT_CONFIGURED' ? 'Live 尚未配置' : '这一版生成没有成功'}</h3>
        <p>{error.message}</p>
        <div className="tl-inline-actions">
          <button type="button" className="tl-button tl-button--dark" onClick={() => setRetry((value) => value + 1)}>
            重试
          </button>
          <button type="button" className="tl-button tl-button--quiet" onClick={() => setMode('mock')}>
            切换 Mock
          </button>
        </div>
        <p className="tl-meta-note">Workspace 中的职业、偏好和已保存依据不会丢失。</p>
      </div>
    );
  }

  if (!runtime && !answer) return null;

  const currentAnalysis = runtime?.analysis ?? answer;
  const canSwitch = Boolean(runtime && currentAnalysis?.responseType === 'visual');

  return (
    <div className="tl-surface-card">
      {error ? (
        <div className="tl-agent-error" role="alert">
          <div>
            <strong>{error.code === 'LIVE_NOT_CONFIGURED' ? 'Live 未配置，已保留上一版界面' : '生成失败，已保留上一版界面'}</strong>
            <p>{error.message}</p>
          </div>
          <div className="tl-agent-error-actions">
            <button type="button" onClick={() => setRetry((value) => value + 1)}>重试</button>
            <button type="button" onClick={() => setMode('mock')}>切换到 Mock</button>
          </div>
        </div>
      ) : null}
      {loading ? <div className="tl-agent-loading">正在请求 Agent…</div> : null}

      {answer && runtime ? (
        <div className="tl-answer-inline">
          <p className="tl-kicker">直接回答</p>
          <NarrativeView analysis={answer} onSwitchVisual={runtime ? () => setViewMode('visual') : undefined} />
          <AgentMeta meta={answer.meta} />
          <WhyPanel analysis={answer} meta={answer.meta} onFeedback={submitFeedback} feedbackSent={feedbackSent} />
        </div>
      ) : null}

      {answer && !runtime ? (
        <>
          <NarrativeView
            analysis={answer}
            onSwitchVisual={() => seedComposer(`请用可视化呈现：${workspace?.activeTask.narrative ?? ''}`)}
          />
          <AgentMeta meta={answer.meta} />
          <WhyPanel analysis={answer} meta={answer.meta} onFeedback={submitFeedback} feedbackSent={feedbackSent} />
        </>
      ) : null}

      {runtime ? (
        <>
          {canSwitch ? (
            <div className="tl-analysis-tabs" role="tablist" aria-label="分析呈现方式">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'visual'}
                className={viewMode === 'visual' ? 'is-active' : ''}
                onClick={() => setViewMode('visual')}
              >
                可视化分析
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'narrative'}
                className={viewMode === 'narrative' ? 'is-active' : ''}
                onClick={() => setViewMode('narrative')}
              >
                AI 解读
              </button>
            </div>
          ) : null}
          {viewMode === 'narrative' && currentAnalysis ? (
            <NarrativeView
              analysis={currentAnalysis}
              onSwitchVisual={canSwitch ? () => setViewMode('visual') : undefined}
            />
          ) : (
            <div className="tl-a2ui-surface" data-testid="a2ui-surface">
              <MarkdownComponentContext.Provider value={PlainMarkdown}>
                <A2uiSurface surface={runtime.surface} />
              </MarkdownComponentContext.Provider>
            </div>
          )}
          <AgentMeta meta={runtime.meta} />
          {runtime.meta.budgetExceeded ? (
            <p className="tl-budget-note">
              本次内容略多（{runtime.meta.componentCount}/{runtime.meta.componentBudget} 组件）。已保留关键证据；可以用追问进一步收束。
            </p>
          ) : null}
          {suggestionsAdded > 0 ? (
            <p className="tl-suggestions-note">
              Agent 从本轮对话新增了 {suggestionsAdded} 条推测，可在顶部“AI 理解”中确认或否定。
            </p>
          ) : null}
          {currentAnalysis && !answer ? (
            <WhyPanel
              analysis={currentAnalysis}
              meta={runtime.meta}
              onFeedback={submitFeedback}
              feedbackSent={feedbackSent}
            />
          ) : null}
        </>
      ) : null}

      {!liveConfigured && mode === 'live' ? (
        <p className="tl-meta-note">Live 未配置：服务端没有可用密钥。当前显示上一版安全界面。</p>
      ) : null}
    </div>
  );
}
