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
import type { AgentRunMeta, A2uiMessage, StageId } from '@tessera/protocol';
import { stageFingerprint } from '@tessera/protocol';
import {
  startSurfaceSync,
  type SurfaceBinding,
  type SurfaceSyncHandle,
  type WorkspaceStore,
} from '@tessera/workspace-state';
import { tesseraCatalog } from '../a2ui/catalog';
import { AgentRequestError, requestAgentTask } from '../lib/api';
import { useWorkspace } from './workspace-context';
import { useProfile } from './ProfileProvider';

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
}

interface LastGood {
  stage: StageId;
  messages: A2uiMessage[];
  meta: AgentRunMeta;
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
          ? {
              ...current,
              preferences: { ...current.preferences, [key]: value },
              updatedAt: now(),
            }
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
  const tokens = meta.usage.totalTokens;
  return (
    <div className="tl-agent-meta" data-testid="agent-meta">
      <span className={`tl-agent-mode tl-agent-mode--${meta.mode}`}>{meta.mode === 'mock' ? 'MOCK' : 'LIVE'}</span>
      <span>{meta.model}</span>
      <span>{meta.latencyMs} ms</span>
      {meta.mode === 'live' ? <span>{tokens} tokens</span> : null}
      {meta.repaired ? <span className="tl-agent-repaired">repaired ×{meta.repairCount}</span> : null}
      {meta.viewType ? <span>view: {meta.viewType}</span> : null}
    </div>
  );
}

export function StageSurface({ stage, surfaceEpoch, surfaceKey, onAction, onBuilt }: StageSurfaceProps) {
  const { sessionId, store, workspace, mode, setMode, liveConfigured, appendConversation } = useWorkspace();
  const { profile } = useProfile();
  const [runtime, setRuntime] = useState<SurfaceRuntime | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<SurfaceError | null>(null);
  const [retry, setRetry] = useState(0);
  const actionRef = useRef(onAction);
  const builtRef = useRef(onBuilt);
  const lastGoodRef = useRef<LastGood | null>(null);
  const syncRef = useRef<SurfaceSyncHandle | null>(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;

  actionRef.current = onAction;
  builtRef.current = onBuilt;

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

    setLoading(true);
    setError(null);
    setRuntime(null);

    const snapshot = store.getState().workspace;
    const fingerprint = stageFingerprint(snapshot, stage);
    const epoch = surfaceEpoch;
    const prior = lastGoodRef.current?.stage === stage ? lastGoodRef.current : null;

    requestAgentTask({
      sessionId,
      mode,
      stage,
      task: snapshot.activeTask.narrative,
      workspace: snapshot,
      profile: profileRef.current,
      surfaceEpoch: epoch,
    })
      .then((response) => {
        if (cancelled) return;
        if (response.surfaceEpoch !== epoch) return;
        if (response.mode !== mode) {
          throw new Error(`Agent mode mismatch: requested ${mode}, received ${response.mode}.`);
        }

        const created = makeProcessor(response.messages, epoch, []);
        processor = created.processor;
        setRuntime({
          processor: created.processor,
          surface: created.surface,
          stage,
          meta: response.meta,
        });
        lastGoodRef.current = {
          stage,
          messages: response.messages,
          meta: response.meta,
        };
        setLoading(false);
        builtRef.current?.(stage, fingerprint);
        const componentCount = response.messages.reduce(
          (count, message) =>
            'updateComponents' in message ? count + message.updateComponents.components.length : count,
          0,
        );
        const notes = response.draft?.notes?.trim();
        appendConversation({
          role: 'agent',
          kind: 'generation',
          text:
            notes ||
            `已生成${VIEW_LABELS[response.meta.viewType ?? ''] ?? '任务界面'}（${response.meta.mode === 'mock' ? 'Mock' : 'Live'}）。`,
          meta: {
            mode: response.meta.mode,
            model: response.meta.model,
            viewType: response.meta.viewType,
            componentCount,
            sourceIds: response.meta.sourceIds,
            latencyMs: response.meta.latencyMs,
            totalTokens: response.meta.usage.totalTokens,
            repaired: response.meta.repaired,
            repairCount: response.meta.repairCount,
            notes: notes ?? null,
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
  }, [sessionId, stage, surfaceEpoch, surfaceKey, mode, store, retry, workspace === null, makeProcessor, appendConversation]);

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
        if (event.direction === 'from-surface') {
          console.debug('[a2ui sync]', event.path);
        }
      },
    });
    sync.start();
    syncRef.current = sync;
    return () => {
      sync.dispose();
      if (syncRef.current === sync) syncRef.current = null;
    };
  }, [runtime, stage, store]);

  if (loading && !runtime) {
    return (
      <div className="tl-surface-card tl-surface-skeleton" aria-busy="true">
        <div className="tl-skeleton-line tl-skeleton-line--lg" />
        <div className="tl-skeleton-line" />
        <div className="tl-skeleton-line" />
        <div className="tl-skeleton-grid">
          <div className="tl-skeleton-block" />
          <div className="tl-skeleton-block" />
        </div>
        <p className="tl-agent-loading-text">{mode === 'live' ? 'Live Agent 正在生成界面…' : '正在加载界面…'}</p>
      </div>
    );
  }

  if (!runtime && error) {
    return (
      <div className="tl-surface-card tl-fallback">
        <p className="tl-kicker">Agent 生成失败</p>
        <h3>{error.code === 'LIVE_NOT_CONFIGURED' ? 'Live 尚未配置' : '这一版界面没有生成成功'}</h3>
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

  if (!runtime) return null;

  return (
    <div className="tl-surface-card">
      {error ? (
        <div className="tl-agent-error" role="alert">
          <div>
            <strong>{error.code === 'LIVE_NOT_CONFIGURED' ? 'Live 未配置，已保留上一版界面' : 'Live 生成失败，已保留上一版界面'}</strong>
            <p>{error.message}</p>
          </div>
          <div className="tl-agent-error-actions">
            <button type="button" onClick={() => setRetry((value) => value + 1)}>重试</button>
            <button type="button" onClick={() => setMode('mock')}>切换到 Mock</button>
          </div>
        </div>
      ) : null}
      {loading ? <div className="tl-agent-loading">正在请求 Agent…</div> : null}
      <div className="tl-a2ui-surface" data-testid="a2ui-surface">
        <MarkdownComponentContext.Provider value={PlainMarkdown}>
          <A2uiSurface surface={runtime.surface} />
        </MarkdownComponentContext.Provider>
      </div>
      <AgentMeta meta={runtime.meta} />
      {!liveConfigured && mode === 'live' ? (
        <p className="tl-meta-note">Live 未配置：服务端没有可用密钥。当前显示上一版安全界面。</p>
      ) : null}
    </div>
  );
}
