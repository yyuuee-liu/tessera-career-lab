import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MessageProcessor,
  type ActionPayload,
  type SurfaceModel,
} from '@a2ui/web_core/v0_9';
import { A2uiSurface, type ReactCatalogComponent } from '@a2ui/react/v0_9';
import type {
  A2uiMessage,
  ActionName,
  WorkspaceState,
} from '@tessera/protocol';
import { isActionName } from '@tessera/protocol';
import {
  createWorkspaceStore,
  loadWorkspace,
  saveWorkspace,
  startSurfaceSync,
  WORKSPACE_STORAGE_KEY,
  type SurfaceBinding,
  type WorkspaceStore,
} from '@tessera/workspace-state';
import './phase0.css';
import { fetchSession, sendAction, type SessionResponse } from '../lib/api';
import { tesseraCatalog } from '../a2ui/catalog';

const SESSION_STORAGE_KEY = 'tessera.career-lab.session.v1';

type LogKind = 'info' | 'inbound' | 'action' | 'sync' | 'error';

interface LogEntry {
  id: string;
  at: string;
  kind: LogKind;
  title: string;
  payload: unknown;
}

interface BootState {
  session: SessionResponse;
  store: WorkspaceStore;
  restored: boolean;
}

const WORKSPACE_BINDINGS: readonly SurfaceBinding[] = [
  {
    path: '/preferences/region',
    read: (workspace) => workspace.preferences.region,
    write: (workspace, value) => {
      if (typeof value !== 'string' || workspace.preferences.region === value) return workspace;
      return {
        ...workspace,
        preferences: { ...workspace.preferences, region: value },
        updatedAt: new Date().toISOString(),
      };
    },
  },
];

function messageType(message: A2uiMessage): string {
  if ('createSurface' in message) return 'createSurface';
  if ('updateComponents' in message) return 'updateComponents';
  if ('updateDataModel' in message) return 'updateDataModel';
  return 'deleteSurface';
}

function eventId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

function WorkspaceSummary({ workspace }: { workspace: WorkspaceState }) {
  return (
    <dl className="workspace-summary">
      <div>
        <dt>已关注</dt>
        <dd>{workspace.selectedRoleIds.length}</dd>
      </div>
      <div>
        <dt>比较集合</dt>
        <dd>{workspace.comparisonRoleIds.length} / 4</dd>
      </div>
      <div>
        <dt>关注地区</dt>
        <dd>{workspace.preferences.region || '尚未填写'}</dd>
      </div>
      <div>
        <dt>活动任务</dt>
        <dd>{workspace.activeTask.module}</dd>
      </div>
    </dl>
  );
}

export default function App() {
  const [boot, setBoot] = useState<BootState | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [surfaces, setSurfaces] = useState<SurfaceModel<ReactCatalogComponent>[]>([]);
  const [events, setEvents] = useState<LogEntry[]>([]);
  const [workspaceView, setWorkspaceView] = useState<WorkspaceState | null>(null);

  const processorRef = useRef<MessageProcessor<ReactCatalogComponent> | null>(null);
  const actionHandlerRef = useRef<(action: ActionPayload) => Promise<void>>(async () => {});
  const storeRef = useRef<WorkspaceStore | null>(null);

  const log = useCallback((kind: LogKind, title: string, payload: unknown) => {
    setEvents((previous) =>
      [
        { id: eventId(), at: new Date().toISOString(), kind, title, payload },
        ...previous,
      ].slice(0, 120),
    );
  }, []);

  // 1. Boot: restore the local workspace, then ask the mock agent for messages.
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const savedSessionId = localStorage.getItem(SESSION_STORAGE_KEY) ?? undefined;
        const session = await fetchSession(savedSessionId);
        if (cancelled) return;

        localStorage.setItem(SESSION_STORAGE_KEY, session.sessionId);

        const restoredWorkspace = loadWorkspace(localStorage);
        const workspace = restoredWorkspace ?? session.workspace;
        const store = createWorkspaceStore(workspace);
        storeRef.current = store;

        log('info', '会话已建立', {
          sessionId: session.sessionId,
          mode: session.mode,
          protocolVersion: session.protocolVersion,
          messages: session.messages.length,
          restoredWorkspace: Boolean(restoredWorkspace),
        });

        setBoot({ session, store, restored: Boolean(restoredWorkspace) });
      } catch (error) {
        if (!cancelled) {
          setBootError(error instanceof Error ? error.message : String(error));
        }
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [log]);

  // 2. Persist Workspace State only. Surfaces are deliberately not persisted.
  useEffect(() => {
    if (!boot) return;
    const { store } = boot;
    setWorkspaceView(store.getState().workspace);
    saveWorkspace(localStorage, store.getState().workspace);
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.revision === previous.revision) return;
      saveWorkspace(localStorage, state.workspace);
      setWorkspaceView(state.workspace);
    });
    return unsubscribe;
  }, [boot]);

  // 3. Create the official A2UI processor, then feed it the agent messages.
  useEffect(() => {
    if (!boot) return;

    const processor = new MessageProcessor<ReactCatalogComponent>(
      [tesseraCatalog],
      (action) => actionHandlerRef.current(action),
      {
        version: 'v0.9',
        reportErrorsOnly: true,
        errorHandler: (error) => {
          log('error', 'A2UI 处理错误', error);
        },
      },
    );

    const syncSurfaces = () => {
      setSurfaces(Array.from(processor.model.surfacesMap.values()));
    };

    const subscriptions = [
      processor.onSurfaceCreated(syncSurfaces),
      processor.onSurfaceDeleted(syncSurfaces),
      processor.model.onError.subscribe((error) => log('error', 'Surface error', error)),
    ];

    processor.processMessages(boot.session.messages);
    syncSurfaces();

    for (const message of boot.session.messages) {
      log('inbound', messageType(message), message);
    }

    processorRef.current = processor;
    return () => {
      for (const subscription of subscriptions) subscription.unsubscribe();
      processor.dispose();
      processorRef.current = null;
    };
  }, [boot, log]);

  // 4. Attach the Workspace State <-> A2UI data-model bridge per surface.
  const surface = surfaces[0];

  useEffect(() => {
    if (!boot || !surface) return;
    const handle = startSurfaceSync({
      store: boot.store,
      surfaceId: surface.id,
      dataModel: surface.dataModel,
      bindings: WORKSPACE_BINDINGS,
      onEvent: (event) => {
        log('sync', `${event.direction} ${event.path}`, event);
      },
    });
    handle.start();
    log('info', `同步桥已挂载：${surface.id}`, {
      bindings: WORKSPACE_BINDINGS.map((binding) => binding.path),
    });
    return () => handle.dispose();
  }, [boot, surface, log]);

  // 5. A2UI action -> transport -> mock agent -> A2UI messages.
  useEffect(() => {
    actionHandlerRef.current = async (action: ActionPayload) => {
      const store = storeRef.current;
      if (!boot || !store) return;

      log('action', `ActionPayload: ${action.name}`, action);

      if (!isActionName(action.name)) {
        log('error', 'Action 不在白名单内', { name: action.name });
        return;
      }
      const name: ActionName = action.name;

      // Local, deterministic first: the workspace is authoritative even if
      // the network request fails. Send the pre-action snapshot so the agent
      // applies the action once, not to an already-mutated workspace.
      const workspaceBeforeAction = store.getState().workspace;
      store.getState().applyAction(
        { name, context: action.context, at: action.timestamp },
        { origin: 'app-shell', reason: `a2ui:${name}` },
      );

      try {
        const response = await sendAction({
          sessionId: boot.session.sessionId,
          surfaceId: action.surfaceId,
          name,
          sourceComponentId: action.sourceComponentId,
          context: action.context,
          timestamp: action.timestamp,
          workspace: workspaceBeforeAction,
        });

        for (const message of response.messages) {
          log('inbound', messageType(message), message);
        }
        processorRef.current?.processMessages(response.messages);

        if (response.error) {
          log('error', `Agent 拒绝了 ${name}`, response.error);
        } else {
          log('info', `Agent 已确认 ${name}`, {
            messages: response.messages.length,
            serverWorkspace: response.workspace,
          });
        }
      } catch (error) {
        log('error', 'Action 请求失败（保留本地状态）', {
          message: error instanceof Error ? error.message : String(error),
        });
      }
    };
  }, [boot, log]);

  function resetWorkspace() {
    localStorage.removeItem(WORKSPACE_STORAGE_KEY);
    localStorage.removeItem(SESSION_STORAGE_KEY);
    window.location.reload();
  }

  if (bootError) {
    return (
      <main className="boot-screen">
        <div className="boot-card">
          <p className="eyebrow">Phase 0 · A2UI PoC</p>
          <h1>无法连接到 Mock Agent</h1>
          <p className="muted">{bootError}</p>
          <p className="muted">
            请确认服务端已启动：<code>pnpm --filter @tessera/server dev</code>
          </p>
          <button type="button" onClick={() => window.location.reload()}>
            重试
          </button>
        </div>
      </main>
    );
  }

  if (!boot) {
    return (
      <main className="boot-screen">
        <div className="boot-card">
          <p className="eyebrow">Phase 0 · A2UI PoC</p>
          <h1>正在连接官方 A2UI Renderer…</h1>
          <p className="muted">加载 workspace 与 agent 消息</p>
        </div>
      </main>
    );
  }

  const workspace = workspaceView ?? boot.store.getState().workspace;
  const surfaceCount = surfaces.length;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Tessera Career Lab</p>
          <h1>Phase 0 · A2UI 链路验证</h1>
        </div>
        <div className="topbar-meta">
          <span className="badge badge--mock">MOCK AGENT</span>
          <span className="badge">A2UI v0.9.1 wire · v0.9 envelope</span>
          <span className="badge">@a2ui/react 0.15.0</span>
          <button type="button" className="ghost-button" onClick={resetWorkspace}>
            重置工作空间
          </button>
        </div>
      </header>

      <div className="workspace-strip">
        <div>
          <span className="strip-label">当前职业</span>
          <strong>{boot.session.role.displayName}</strong>
        </div>
        <WorkspaceSummary workspace={workspace} />
        <div className="strip-status">
          <span className={`status-dot ${boot.restored ? 'status-dot--restored' : ''}`} />
          {boot.restored ? '已从本地恢复工作空间' : '新建本地工作空间'}
          <span className="muted"> · session {boot.session.sessionId.slice(0, 8)}</span>
        </div>
      </div>

      <main className="main-grid">
        <section className="surface-column">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Official renderer output</p>
              <h2>A2UI Surface · Explore</h2>
            </div>
            <div className="section-heading-meta">
              <span>{surfaceCount} surface</span>
              <span>catalog v0.9</span>
            </div>
          </div>

          {surface ? (
            <div className="surface-frame" data-testid="a2ui-surface">
              <A2uiSurface surface={surface} />
            </div>
          ) : (
            <div className="empty-state">
              <h3>Agent 尚未创建 surface</h3>
              <p>初始消息中没有可渲染的 createSurface。查看右侧日志。</p>
            </div>
          )}

          <div className="surface-footnote">
            <strong>已注册组件：</strong>{' '}
            {['Column', 'Row', 'Card', 'Text', 'TextField', 'Button', 'EvidenceChip'].join(' · ')}
            <span className="muted">
              {' '}
              — Basic Catalog 与 1 个自定义组件由同一 Catalog 注册，服务端只发送组件名与属性。
            </span>
          </div>
        </section>

        <aside className="inspector">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Evidence</p>
              <h2>消息与动作日志</h2>
            </div>
            <span className="counter">{events.length}</span>
          </div>

          <div className="inspector-actions">
            <button type="button" className="ghost-button" onClick={() => setEvents([])}>
              清空日志
            </button>
            <span className="muted">最新在上</span>
          </div>

          <ol className="log-list" data-testid="event-log">
            {events.length === 0 && <li className="log-empty">尚无事件</li>}
            {events.map((entry) => (
              <li key={entry.id} className={`log-entry log-entry--${entry.kind}`}>
                <div className="log-entry-head">
                  <span className="log-kind">{entry.kind}</span>
                  <span className="log-time">{entry.at.slice(11, 19)}</span>
                </div>
                <p className="log-title">{entry.title}</p>
                <details>
                  <summary>JSON</summary>
                  <pre>{JSON.stringify(entry.payload, null, 2)}</pre>
                </details>
              </li>
            ))}
          </ol>
        </aside>
      </main>
    </div>
  );
}
