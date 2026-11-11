import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MessageProcessor,
  type ActionPayload,
  type SurfaceModel,
} from '@a2ui/web_core/v0_9';
import { A2uiSurface, MarkdownComponentContext, type ReactCatalogComponent } from '@a2ui/react/v0_9';
import type { StageId } from '@tessera/protocol';
import { stageFingerprint } from '@tessera/protocol';
import {
  startSurfaceSync,
  type SurfaceBinding,
  type SurfaceSyncHandle,
  type WorkspaceStore,
} from '@tessera/workspace-state';
import { tesseraCatalog } from '../a2ui/catalog';
import { requestSurface } from '../lib/api';
import { useWorkspace } from './workspace-context';

interface StageSurfaceProps {
  stage: StageId;
  surfaceEpoch: number;
  surfaceKey: string;
  onAction(action: ActionPayload, surfaceEpoch: number): void;
  onBuilt?(stage: StageId, fingerprint: string): void;
}

const now = () => new Date().toISOString();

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

export function StageSurface({ stage, surfaceEpoch, surfaceKey, onAction, onBuilt }: StageSurfaceProps) {
  const { sessionId, store, workspace } = useWorkspace();
  const [runtime, setRuntime] = useState<{
    processor: MessageProcessor<ReactCatalogComponent>;
    surface: SurfaceModel<ReactCatalogComponent>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const actionRef = useRef(onAction);
  const builtRef = useRef(onBuilt);
  const syncRef = useRef<SurfaceSyncHandle | null>(null);

  actionRef.current = onAction;
  builtRef.current = onBuilt;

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
    const processingErrors: unknown[] = [];

    requestSurface({
      sessionId,
      stage,
      surfaceEpoch: epoch,
      fingerprint,
      workspace: snapshot,
    })
      .then((response) => {
        if (cancelled) return;
        if (response.surfaceEpoch !== epoch) return;

        processor = new MessageProcessor<ReactCatalogComponent>(
          [tesseraCatalog],
          (action) => actionRef.current(action, epoch),
          {
            version: 'v0.9',
            reportErrorsOnly: true,
            errorHandler: (processingError) => {
              processingErrors.push(processingError);
              console.error('[a2ui] stage processing error', processingError);
            },
          },
        );
        processor.processMessages(response.messages);
        if (processingErrors.length > 0) {
          throw new Error('A2UI 消息未通过 renderer 校验，已保留安全回退。');
        }
        const surface = [...processor.model.surfacesMap.values()][0];
        if (!surface) throw new Error('Agent 没有创建可渲染的 surface。');
        setRuntime({ processor, surface });
        setLoading(false);
        builtRef.current?.(stage, response.fingerprint);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        processor?.dispose();
        setLoading(false);
        setError(cause instanceof Error ? cause.message : String(cause));
      });

    return () => {
      cancelled = true;
      syncRef.current?.dispose();
      syncRef.current = null;
      processor?.dispose();
    };
  }, [sessionId, stage, surfaceEpoch, surfaceKey, store, retry, workspace === null]);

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

  if (loading) {
    return (
      <div className="tl-surface-card tl-surface-skeleton" aria-busy="true">
        <div className="tl-skeleton-line tl-skeleton-line--lg" />
        <div className="tl-skeleton-line" />
        <div className="tl-skeleton-line" />
        <div className="tl-skeleton-grid">
          <div className="tl-skeleton-block" />
          <div className="tl-skeleton-block" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="tl-surface-card tl-fallback">
        <p className="tl-kicker">A2UI surface 暂时不可用</p>
        <h3>Agent 没有生成这一阶段的界面</h3>
        <p>{error}</p>
        <div className="tl-inline-actions">
          <button type="button" className="tl-button tl-button--dark" onClick={() => setRetry((value) => value + 1)}>
            重试生成
          </button>
        </div>
        <p className="tl-meta-note">你仍然可以通过阶段条切换，工作台里的选择不会丢失。</p>
      </div>
    );
  }

  if (!runtime) return null;

  return (
    <div className="tl-surface-card tl-a2ui-surface" data-testid="a2ui-surface">
      <MarkdownComponentContext.Provider value={PlainMarkdown}>
        <A2uiSurface surface={runtime.surface} />
      </MarkdownComponentContext.Provider>
    </div>
  );
}
