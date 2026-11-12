import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { ActionPayload } from '@a2ui/web_core/v0_9';
import {
  createInitialWorkspace,
  isActionName,
  isStageId,
  migrateWorkspace,
  type AgentMode,
  type RoutedIntent,
  type StageId,
  type WorkspaceState,
} from '@tessera/protocol';
import {
  ActionQueue,
  applyRoutedIntent,
  createWorkspaceStore,
  loadWorkspace,
  saveWorkspace,
  WORKSPACE_STORAGE_KEY,
  type WorkspaceStore,
} from '@tessera/workspace-state';
import { getRole } from '@tessera/career-data';
import {
  fetchSession,
  requestIntent,
  sendAction,
  type DatasetMeta,
  type SessionResponse,
} from '../lib/api';
import type { ClarificationRecord } from '@tessera/user-understanding';
import {
  appendConversationEvent,
  createTaskConversation,
  loadTaskConversation,
  saveTaskConversation,
  type ConversationEvent,
  type TaskConversation,
} from './task-conversation';

const SESSION_STORAGE_KEY = 'tessera.career-lab.session.v1';
const MODE_STORAGE_KEY = 'tessera.career-lab.mode.v1';
const CLARIFICATION_STORAGE_KEY = 'tessera.career-lab.clarifications.v1';

interface Toast {
  id: string;
  tone: 'neutral' | 'success' | 'warning';
  message: string;
}

export interface WorkspaceContextValue {
  ready: boolean;
  error: string | null;
  dataset: DatasetMeta | null;
  mode: AgentMode;
  setMode(mode: AgentMode): void;
  liveConfigured: boolean;
  agentConfig: SessionResponse['agent'] | null;
  sessionId: string | null;
  store: WorkspaceStore | null;
  workspace: WorkspaceState | null;
  revision: number;
  pathname: string;
  stage: StageId;
  toast: Toast | null;
  dismissToast(): void;
  navigate(path: string, replace?: boolean): void;
  navigateStage(stage: StageId, options?: { replace?: boolean; preserveNarrative?: boolean }): void;
  navigateHome(): void;
  focusRole(roleId: string): void;
  addToCompare(roleId: string): void;
  removeFromCompare(roleId: string): void;
  replaceComparisonRole(oldRoleId: string, newRoleId: string): void;
  toggleFavorite(roleId: string): void;
  setTargetRole(roleId: string): void;
  setDimensions(dimensions: string[]): void;
  updatePreference(key: string, value: string): void;
  previewTask(text: string): Promise<RoutedIntent | null>;
  confirmPendingIntent(): void;
  dismissPendingIntent(): void;
  pendingIntent: { text: string; intent: RoutedIntent } | null;
  surfaceNonce: number;
  clarifications: Record<string, ClarificationRecord>;
  recordClarification(record: ClarificationRecord): void;
  conversation: TaskConversation;
  appendConversation(event: Omit<ConversationEvent, 'id' | 'at'> & { at?: string }): void;
  clearConversation(): void;
  newTask(): void;
  newWorkspace(): void;
  composerSeed: { id: string; text: string } | null;
  seedComposer(text: string): void;
  dispatchA2uiAction(action: ActionPayload, surfaceEpoch: number): Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function now(): string {
  return new Date().toISOString();
}

function toastId(): string {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function stageNarrative(stage: StageId, workspace: WorkspaceState): string {
  const firstRole = workspace.focusedRoleId
    ? getRole(workspace.focusedRoleId)?.displayName
    : workspace.comparisonRoleIds[0]
      ? getRole(workspace.comparisonRoleIds[0])?.displayName
      : null;

  switch (stage) {
    case 'explore':
      return firstRole ? `了解${firstRole}，判断是否值得继续。` : '探索一个职业，看看它是否值得继续了解。';
    case 'compare':
      return workspace.comparisonRoleIds.length >= 2
        ? `比较这 ${workspace.comparisonRoleIds.length} 个职业的职责、技能与交付物。`
        : '选择 2–4 个职业，把它们放在同一张桌上。';
    case 'decide':
      return '梳理你的偏好和硬约束，看看哪些条件满足、哪些仍需确认。';
    case 'prepare':
      return workspace.targetRoleId
        ? `为${getRole(workspace.targetRoleId)?.displayName ?? '目标职业'}准备下一步。`
        : '为目标职业生成准备清单，并跟进完成进度。';
  }
}

function withStageNarrative(
  workspace: WorkspaceState,
  stage: StageId,
  at: string,
): WorkspaceState {
  const targetRoleId =
    stage === 'prepare'
      ? workspace.targetRoleId ?? workspace.focusedRoleId ?? workspace.comparisonRoleIds[0] ?? null
      : workspace.targetRoleId;
  const next: WorkspaceState = {
    ...workspace,
    activeStage: stage,
    targetRoleId,
    stageMeta: {
      ...workspace.stageMeta,
      [stage]: { ...workspace.stageMeta[stage], lastVisitedAt: at },
    },
    updatedAt: at,
  };
  return {
    ...next,
    activeTask: {
      ...workspace.activeTask,
      module: stage,
      narrative: stageNarrative(stage, next),
      updatedAt: at,
    },
  };
}

function actionLabelForConversation(name: string, context: Record<string, unknown>): string {
  const roleId = typeof context.roleId === 'string' ? context.roleId : null;
  const roleName = roleId ? getRole(roleId)?.displayName ?? roleId : null;
  switch (name) {
    case 'select_role':
      return roleName ? `查看了 ${roleName}` : '选择了一个职业';
    case 'add_to_compare':
      return roleName ? `把 ${roleName} 加入比较` : '加入比较';
    case 'remove_from_compare':
      return roleName ? `把 ${roleName} 移出比较` : '移出比较';
    case 'set_target_role':
      return roleName ? `把 ${roleName} 设为目标职业` : '设置目标职业';
    case 'change_dimension':
      return '调整了比较维度';
    case 'update_preference':
      return '调整了职业偏好';
    case 'save_decision_note':
      return '保存了一条决策依据';
    case 'navigate_stage':
      return `进入 ${String(context.stage ?? '下一个')} 阶段`;
    default:
      return `执行操作：${name}`;
  }
}

function routeStage(pathname: string): StageId | null {
  if (pathname !== '/workspace') return null;
  const stage = new URLSearchParams(window.location.search).get('stage');
  return isStageId(stage) ? stage : null;
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [boot, setBoot] = useState<{
    session: SessionResponse;
    store: WorkspaceStore;
    restored: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [revision, setRevision] = useState(0);
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [toast, setToast] = useState<Toast | null>(null);
  const [mode, setModeState] = useState<AgentMode>(() =>
    localStorage.getItem(MODE_STORAGE_KEY) === 'live' ? 'live' : 'mock',
  );
  const [pendingIntent, setPendingIntent] = useState<{ text: string; intent: RoutedIntent } | null>(null);
  const [conversation, setConversation] = useState<TaskConversation>(
    () => loadTaskConversation(localStorage) ?? createTaskConversation(),
  );
  const [composerSeed, setComposerSeed] = useState<{ id: string; text: string } | null>(null);
  const [surfaceNonce, setSurfaceNonce] = useState(0);
  const [clarifications, setClarifications] = useState<Record<string, ClarificationRecord>>(() => {
    try {
      return JSON.parse(localStorage.getItem(CLARIFICATION_STORAGE_KEY) ?? '{}') as Record<string, ClarificationRecord>;
    } catch {
      return {};
    }
  });
  const actionQueueRef = useRef(new ActionQueue());
  const storeRef = useRef<WorkspaceStore | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const savedSessionId = localStorage.getItem(SESSION_STORAGE_KEY) ?? undefined;
        const session = await fetchSession(savedSessionId);
        if (cancelled) return;

        localStorage.setItem(SESSION_STORAGE_KEY, session.sessionId);
        const restored = loadWorkspace(localStorage);
        const initial = restored ?? migrateWorkspace(session.workspace);
        const store = createWorkspaceStore(initial);
        storeRef.current = store;

        const urlStage = routeStage(window.location.pathname);
        if (urlStage && urlStage !== initial.activeStage) {
          store.getState().mutate(
            (current) => withStageNarrative(current, urlStage, now()),
            { origin: 'app-shell', reason: 'url-stage' },
          );
        }

        setWorkspace(store.getState().workspace);
        setRevision(store.getState().revision);
        setBoot({ session, store, restored: Boolean(restored) });
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    localStorage.setItem(MODE_STORAGE_KEY, mode);
  }, [mode]);

  useEffect(() => {
    saveTaskConversation(localStorage, conversation);
  }, [conversation]);

  useEffect(() => {
    localStorage.setItem(CLARIFICATION_STORAGE_KEY, JSON.stringify(clarifications));
  }, [clarifications]);

  useEffect(() => {
    if (boot && !boot.session.liveConfigured) {
      setModeState('mock');
    }
    // Only on boot: a user can still switch to Live afterwards to see the
    // explicit configuration error.
  }, [boot]);

  useEffect(() => {
    if (!boot) return;
    const unsubscribe = boot.store.subscribe((state, previous) => {
      if (state.revision === previous.revision) return;
      setWorkspace(state.workspace);
      setRevision(state.revision);
      saveWorkspace(localStorage, state.workspace);
    });
    saveWorkspace(localStorage, boot.store.getState().workspace);
    return unsubscribe;
  }, [boot]);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
      const stage = routeStage(window.location.pathname);
      if (stage && storeRef.current) {
        storeRef.current.getState().mutate(
          (current) => withStageNarrative(current, stage, now()),
          { origin: 'app-shell', reason: 'popstate' },
        );
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string, replace = false) => {
    if (`${window.location.pathname}${window.location.search}` === path) return;
    if (replace) window.history.replaceState(null, '', path);
    else window.history.pushState(null, '', path);
    setPathname(window.location.pathname);
  }, []);

  const stage = workspace?.activeStage ?? 'explore';
  const sessionId = boot?.session.sessionId ?? null;

  const navigateStage = useCallback(
    (nextStage: StageId, options: { replace?: boolean; preserveNarrative?: boolean } = {}) => {
      const store = storeRef.current;
      if (!store) return;
      if (!options.preserveNarrative) {
        store.getState().mutate(
          (current) => withStageNarrative(current, nextStage, now()),
          { origin: 'app-shell', reason: 'navigate-stage' },
        );
      }
      navigate(`/workspace?stage=${nextStage}`, options.replace ?? false);
    },
    [navigate],
  );

  const navigateHome = useCallback(() => navigate('/'), [navigate]);

  const setMode = useCallback((nextMode: AgentMode) => {
    setModeState(nextMode);
  }, []);

  const showToast = useCallback((message: string, tone: Toast['tone'] = 'neutral') => {
    setToast({ id: toastId(), tone, message });
    window.setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 4200);
  }, []);

  const focusRole = useCallback((roleId: string) => {
    const store = storeRef.current;
    if (!store) return;
    const name = getRole(roleId)?.displayName ?? roleId;
    store.getState().mutate(
      (current) => ({
        ...current,
        // Viewing a role is not the same as favoriting it.
        focusedRoleId: roleId,
        activeTask: {
          ...current.activeTask,
          intent: 'explore',
          narrative: `了解${name}，判断是否值得继续。`,
          updatedAt: now(),
        },
        updatedAt: now(),
      }),
      { origin: 'app-shell', reason: 'focus-role' },
    );
  }, []);

  const addToCompare = useCallback((roleId: string) => {
    const store = storeRef.current;
    if (!store) return;
    const state = store.getState().workspace;
    if (state.comparisonRoleIds.includes(roleId)) {
      showToast('这个职业已经在比较集合中。', 'neutral');
      return;
    }
    if (state.comparisonRoleIds.length >= 4) {
      showToast('比较集合最多 4 个职业，请先移除一个。', 'warning');
      return;
    }
    const result = store.getState().applyAction(
      { name: 'add_to_compare', context: { roleId }, at: now() },
      { origin: 'app-shell', reason: 'add-to-compare' },
    );
    if (result.changed) showToast('已加入比较，尚未进入比较阶段。', 'success');
  }, [showToast]);

  const replaceComparisonRole = useCallback((oldRoleId: string, newRoleId: string) => {
    const store = storeRef.current;
    if (!store || oldRoleId === newRoleId) return;
    const current = store.getState().workspace;
    if (!current.comparisonRoleIds.includes(oldRoleId)) return;
    if (current.comparisonRoleIds.includes(newRoleId)) {
      showToast('这个职业已经在比较集合中。', 'neutral');
      return;
    }
    store.getState().mutate(
      (workspace) => ({
        ...workspace,
        comparisonRoleIds: workspace.comparisonRoleIds.map((roleId) =>
          roleId === oldRoleId ? newRoleId : roleId,
        ),
        focusedRoleId: workspace.focusedRoleId === oldRoleId ? newRoleId : workspace.focusedRoleId,
        targetRoleId: workspace.targetRoleId === oldRoleId ? newRoleId : workspace.targetRoleId,
        activeTask: {
          ...workspace.activeTask,
          narrative: workspace.activeTask.narrative,
          updatedAt: now(),
        },
        updatedAt: now(),
      }),
      { origin: 'app-shell', reason: `replace-compare:${oldRoleId}->${newRoleId}` },
    );
    const name = getRole(newRoleId)?.displayName ?? newRoleId;
    showToast(`已替换为${name}；比较维度保持不变。`, 'success');
  }, [showToast]);

  const toggleFavorite = useCallback((roleId: string) => {
    const store = storeRef.current;
    if (!store) return;
    const current = store.getState().workspace;
    const wasFavorite = current.selectedRoleIds.includes(roleId);
    store.getState().mutate(
      (workspace) => ({
        ...workspace,
        selectedRoleIds: wasFavorite
          ? workspace.selectedRoleIds.filter((id) => id !== roleId)
          : [...workspace.selectedRoleIds, roleId],
        updatedAt: now(),
      }),
      { origin: 'app-shell', reason: `favorite:${roleId}` },
    );
    showToast(wasFavorite ? '已取消收藏。' : '已收藏；不会自动加入比较。', 'neutral');
  }, [showToast]);

  const removeFromCompare = useCallback((roleId: string) => {
    storeRef.current?.getState().applyAction(
      { name: 'remove_from_compare', context: { roleId }, at: now() },
      { origin: 'app-shell', reason: 'remove-from-compare' },
    );
  }, []);

  const setTargetRole = useCallback((roleId: string) => {
    const store = storeRef.current;
    if (!store) return;
    const result = store.getState().applyAction(
      { name: 'set_target_role', context: { roleId }, at: now() },
      { origin: 'app-shell', reason: 'set-target-role' },
    );
    if (result.changed) showToast('已设为目标职业。', 'success');
  }, [showToast]);

  const setDimensions = useCallback((dimensions: string[]) => {
    storeRef.current?.getState().applyAction(
      { name: 'change_dimension', context: { dimensions }, at: now() },
      { origin: 'app-shell', reason: 'dimensions' },
    );
  }, []);

  const updatePreference = useCallback((key: string, value: string) => {
    storeRef.current?.getState().applyAction(
      { name: 'update_preference', context: { key, value }, at: now() },
      { origin: 'app-shell', reason: 'preference' },
    );
  }, []);

  const appendConversation = useCallback(
    (event: Omit<ConversationEvent, 'id' | 'at'> & { at?: string }) => {
      setConversation((current) => appendConversationEvent(current, event));
    },
    [],
  );

  const clearConversation = useCallback(() => {
    setConversation(createTaskConversation());
    setClarifications({});
  }, []);

  const recordClarification = useCallback((record: ClarificationRecord) => {
    setClarifications((current) => ({ ...current, [record.taskId]: record }));

    // Clarification answers are task-specific: apply only the parts that map to
    // Workspace State. They never update the long-term Profile automatically.
    if (record.skipped) return;
    const store = storeRef.current;
    if (!store) return;
    const priority = record.answers.find((answer) => answer.questionId === 'decision-priority');
    const values = Array.isArray(priority?.value) ? priority.value : [];
    const timeBudget = record.answers.find((answer) => answer.questionId === 'time-budget');
    const mustHave = new Set(store.getState().workspace.constraints.mustHave);
    let contentFocus = store.getState().workspace.preferences.contentFocus;
    let incomeImportance = store.getState().workspace.preferences.incomeImportance;
    let learningInvestment = store.getState().workspace.preferences.learningInvestment;
    if (values.includes('content')) contentFocus = '内容';
    if (values.includes('income')) incomeImportance = '高';
    if (values.includes('stability')) mustHave.add('稳定性');
    if (values.includes('growth')) mustHave.add('成长空间');
    if (values.includes('location')) mustHave.add('地点机会');
    if (typeof timeBudget?.value === 'number') {
      learningInvestment = timeBudget.value <= 5 ? '低' : timeBudget.value <= 15 ? '中等' : '高';
    }
    const current = store.getState().workspace;
    if (
      contentFocus === current.preferences.contentFocus &&
      incomeImportance === current.preferences.incomeImportance &&
      learningInvestment === current.preferences.learningInvestment &&
      mustHave.size === current.constraints.mustHave.length
    ) {
      return;
    }
    store.getState().mutate(
      (workspace) => ({
        ...workspace,
        preferences: { ...workspace.preferences, contentFocus, incomeImportance, learningInvestment },
        constraints: { ...workspace.constraints, mustHave: [...mustHave] },
        updatedAt: now(),
      }),
      { origin: 'app-shell', reason: 'clarification-to-task' },
    );
  }, []);

  const applyIntent = useCallback(
    (intent: RoutedIntent) => {
      const store = storeRef.current;
      if (!store) return;
      store.getState().mutate(
        (current) => applyRoutedIntent(current, intent, now()),
        { origin: 'app-shell', reason: `intent:${intent.kind}` },
      );

      if (intent.kind === 'clarify') {
        showToast(intent.clarification ?? '我需要一点更多信息才能开始。', 'warning');
        return;
      }
      navigateStage(intent.stage, { preserveNarrative: true });
    },
    [navigateStage, showToast],
  );

  const previewTask = useCallback(
    async (text: string) => {
      const store = storeRef.current;
      if (!store || !sessionId) return null;
      try {
        const response = await requestIntent({
          sessionId,
          text,
          workspace: store.getState().workspace,
        });
        setPendingIntent({ text, intent: response.intent });
        return response.intent;
      } catch (cause) {
        showToast(cause instanceof Error ? cause.message : '没有理解这个任务。', 'warning');
        return null;
      }
    },
    [sessionId, showToast],
  );

  const dismissPendingIntent = useCallback(() => setPendingIntent(null), []);

  const confirmPendingIntent = useCallback(() => {
    if (!pendingIntent) return;
    const { text, intent } = pendingIntent;
    setPendingIntent(null);
    setComposerSeed(null);

    if (intent.kind === 'clarify') {
      appendConversation({
        role: 'agent',
        kind: 'message',
        text: intent.clarification ?? '需要更多信息才能开始。',
        meta: { confidence: intent.confidence },
      });
      showToast(intent.clarification ?? '需要更多信息才能开始。', 'warning');
      return;
    }

    appendConversation({ role: 'user', kind: 'message', text });
    appendConversation({
      role: 'agent',
      kind: 'intent',
      text: intent.narrative,
      meta: {
        stage: intent.stage,
        kind: intent.kind,
        roleIds: intent.roleIds ?? [],
        confidence: intent.confidence,
      },
    });
    applyIntent(intent);
    setSurfaceNonce((value) => value + 1);
  }, [appendConversation, applyIntent, pendingIntent, showToast]);

  const seedComposer = useCallback((text: string) => {
    setComposerSeed({ id: toastId(), text });
  }, []);

  const newTask = useCallback(() => {
    const store = storeRef.current;
    if (!store) return;
    const current = store.getState().workspace;
    store.getState().mutate(
      (workspace) => ({
        ...workspace,
        activeTask: {
          ...workspace.activeTask,
          intent: 'new_task',
          surfaceId: null,
          narrative: '新任务：描述你想了解、比较或准备的下一步。',
          updatedAt: now(),
        },
        updatedAt: now(),
      }),
      { origin: 'app-shell', reason: 'new-task' },
    );
    clearConversation();
    setPendingIntent(null);
    navigate(`/workspace?stage=${current.activeStage}`);
    showToast('已开始新任务；职业、比较集合和偏好都保留了。', 'success');
  }, [clearConversation, navigate, showToast]);

  const newWorkspace = useCallback(() => {
    const store = storeRef.current;
    if (!store) return;
    store.getState().reset(createInitialWorkspace(now()), {
      origin: 'app-shell',
      reason: 'new-workspace',
    });
    clearConversation();
    setPendingIntent(null);
    setComposerSeed(null);
    setSurfaceNonce((value) => value + 1);
    navigate('/workspace?stage=explore');
    showToast('已创建新工作台；My Profile 保留，旧工作台数据已清空。', 'warning');
  }, [clearConversation, navigate, showToast]);

  const dispatchA2uiAction = useCallback(
    async (action: ActionPayload, surfaceEpoch: number) => {
      const store = storeRef.current;
      if (!store) return;
      if (!isActionName(action.name)) {
        showToast(`未知操作：${action.name}`, 'warning');
        return;
      }
      const actionName = action.name;

      const before = store.getState().workspace;
      const baseRevision = store.getState().revision;
      const actionId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;

      if (action.name === 'navigate_stage') {
        const nextStage = action.context.stage;
        if (isStageId(nextStage)) navigateStage(nextStage);
      } else {
        const result = store.getState().applyAction(
          { name: actionName, context: action.context, at: action.timestamp },
          { origin: 'app-shell', reason: `a2ui:${action.name}` },
        );
        if (action.name === 'save_decision_note' && result.changed) {
          showToast('决策依据已保存到工作台。', 'success');
        }
      }

      appendConversation({
        role: 'action',
        kind: 'action',
        text: actionLabelForConversation(actionName, action.context),
        meta: { name: actionName, context: action.context },
      });

      await actionQueueRef.current.enqueue(async () => {
        try {
          const response = await sendAction({
            sessionId: boot?.session.sessionId ?? '',
            surfaceId: action.surfaceId,
            name: actionName,
            sourceComponentId: action.sourceComponentId,
            context: action.context,
            timestamp: action.timestamp,
            actionId,
            baseRevision,
            surfaceEpoch,
            workspace: before,
          });
          if (response.deduplicated) {
            showToast('这个操作已经处理过，没有重复生效。', 'neutral');
          }
          if (response.error) {
            showToast(response.error.message, 'warning');
          }
        } catch (cause) {
          showToast(cause instanceof Error ? cause.message : '操作暂时没有同步到 Agent。', 'warning');
        }
      });
    },
    [boot?.session.sessionId, navigateStage, showToast],
  );

  return (
    <WorkspaceContext.Provider
      value={{
        ready: Boolean(boot),
        error,
        dataset: boot?.session.dataset ?? null,
        mode,
        setMode,
        liveConfigured: boot?.session.liveConfigured ?? false,
        agentConfig: boot?.session.agent ?? null,
        sessionId,
        store: boot?.store ?? null,
        workspace,
        revision,
        pathname,
        stage,
        toast,
        dismissToast: () => setToast(null),
        navigate,
        navigateStage,
        navigateHome,
        focusRole,
        addToCompare,
        removeFromCompare,
        replaceComparisonRole,
        toggleFavorite,
        setTargetRole,
        setDimensions,
        updatePreference,
        previewTask,
        confirmPendingIntent,
        dismissPendingIntent,
        pendingIntent,
        surfaceNonce,
        clarifications,
        recordClarification,
        conversation,
        appendConversation,
        clearConversation,
        newTask,
        newWorkspace,
        composerSeed,
        seedComposer,
        dispatchA2uiAction,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return value;
}
