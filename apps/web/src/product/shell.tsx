import type { StageId, WorkspaceState } from '@tessera/protocol';
import { STAGES } from '@tessera/protocol';
import { getStageView } from '@tessera/workspace-state';
import { getRole } from '@tessera/career-data';
import { useProfile } from './ProfileProvider';
import { useUnderstanding } from './UnderstandingProvider';
import { useWorkspace } from './workspace-context';

export function TopBar({ onOpenWorkbench }: { onOpenWorkbench?: () => void }) {
  const { pathname, workspace, dataset, mode, setMode, liveConfigured, navigateHome, navigateStage, navigate } = useWorkspace();
  const { hasProfile } = useProfile();
  const { reviewCount, openUnderstanding } = useUnderstanding();
  const hasWorkspace = Boolean(
    workspace &&
      (workspace.selectedRoleIds.length > 0 ||
        workspace.comparisonRoleIds.length > 0 ||
        workspace.preferences.contentFocus ||
        workspace.savedFindings.length > 0),
  );

  return (
    <header className="tl-topbar">
      <button type="button" className="tl-brand" onClick={navigateHome} aria-label="回到首页">
        <span className="tl-brand-mark">T</span>
        <span className="tl-brand-name">Tessera Career Lab</span>
      </button>

      <div className="tl-topbar-center">
        {pathname === '/workspace' ? (
          <>
            <button type="button" className="tl-breadcrumb-home" onClick={navigateHome}>
              首页
            </button>
            <span className="tl-breadcrumb-sep">/</span>
            <span className="tl-workspace-label">Career Workspace</span>
            <ModeSwitch mode={mode} setMode={setMode} liveConfigured={liveConfigured} />
            <span className="tl-mode-caption">{mode === 'mock' ? 'Mock 示例数据' : 'Live 生成'}</span>
            {dataset ? (
              <span className="tl-dataset-note">
                {dataset.roleCount} 个职业 · {dataset.profileCount} 个画像
              </span>
            ) : null}
          </>
        ) : (
          <>
            <ModeSwitch mode={mode} setMode={setMode} liveConfigured={liveConfigured} />
            <span className="tl-mode-caption">{mode === 'mock' ? 'Mock 示例数据' : 'Live 生成'}</span>
            <span className="tl-topbar-home-note">从探索到准备，一条可以回溯的职业工作流</span>
          </>
        )}
      </div>

      <div className="tl-topbar-actions">
        <button type="button" className="tl-understanding-trigger" onClick={openUnderstanding}>
          AI 理解 <span>{reviewCount}</span>
        </button>
        {pathname === '/workspace' && onOpenWorkbench ? (
          <button type="button" className="tl-button tl-button--dark" onClick={onOpenWorkbench}>
            <span className="tl-workbench-full">工作台摘要</span>
            <span className="tl-workbench-short">工作台</span>
            {workspace ? <span className="tl-count">{workspace.selectedRoleIds.length}</span> : null}
          </button>
        ) : null}
        <button
          type="button"
          className="tl-button tl-button--quiet tl-profile-link"
          onClick={() => navigate('/profile')}
          aria-label="My Profile"
        >
          <span className="tl-profile-link-full">My Profile{hasProfile ? '' : ' · 未完善'}</span>
          <span className="tl-profile-link-short">档案</span>
        </button>
        {pathname !== '/workspace' && hasWorkspace ? (
          <button
            type="button"
            className="tl-button tl-button--dark"
            onClick={() => navigateStage(workspace?.activeStage ?? 'explore')}
          >
            打开工作台
          </button>
        ) : null}
      </div>
    </header>
  );
}

function ModeSwitch({
  mode,
  setMode,
  liveConfigured,
}: {
  mode: 'mock' | 'live';
  setMode(mode: 'mock' | 'live'): void;
  liveConfigured: boolean;
}) {
  return (
    <div className="tl-mode-switch" role="group" aria-label="Agent 模式">
      <button
        type="button"
        className={mode === 'mock' ? 'is-active' : ''}
        onClick={() => setMode('mock')}
        title="确定性 Mock 数据，不调用真实模型"
      >
        Mock
      </button>
      <button
        type="button"
        className={`${mode === 'live' ? 'is-active' : ''} ${liveConfigured ? '' : 'is-unconfigured'}`}
        onClick={() => setMode('live')}
        title={liveConfigured ? '调用 DeepSeek 实时生成' : 'Live 未配置：服务端没有可用密钥'}
      >
        Live
        {!liveConfigured ? <span className="tl-mode-warning" aria-label="未配置" /> : null}
      </button>
    </div>
  );
}

export function StageRail({ onSelect }: { onSelect(stage: StageId): void }) {
  const { workspace, stage } = useWorkspace();
  if (!workspace) return null;

  return (
    <nav className="tl-stage-rail" aria-label="职业工作流阶段">
      {STAGES.map((definition) => {
        const view = getStageView(workspace, definition.id);
        const active = stage === definition.id;
        return (
          <button
            key={definition.id}
            type="button"
            className={`tl-stage-step ${active ? 'is-active' : ''} tl-stage-step--${view.status}`}
            onClick={() => onSelect(definition.id)}
            aria-current={active ? 'step' : undefined}
          >
            <span className="tl-stage-index">{String(definition.index).padStart(2, '0')}</span>
            <span className="tl-stage-copy">
              <span className="tl-stage-name">{definition.shortLabel}</span>
              <span className="tl-stage-hint">{view.hint}</span>
            </span>
            {view.status === 'stale' ? <span className="tl-stage-dot" title="有新信息，等待更新" /> : null}
          </button>
        );
      })}
    </nav>
  );
}

export function nextSuggestion(
  workspace: WorkspaceState,
  currentStage: StageId,
): { label: string; stage: StageId } {
  if (currentStage === 'prepare') {
    return { label: '回决策检查依据', stage: 'decide' };
  }
  if (currentStage === 'decide') {
    return workspace.savedFindings.length > 0
      ? { label: '查看准备清单', stage: 'prepare' }
      : { label: '保存依据并进入准备', stage: 'prepare' };
  }
  if (currentStage === 'compare') {
    return workspace.comparisonRoleIds.length >= 2
      ? { label: '进入决策', stage: 'decide' }
      : { label: '继续选择职业', stage: 'explore' };
  }
  if (workspace.comparisonRoleIds.length >= 2) {
    return { label: '进入决策', stage: 'decide' };
  }
  if (workspace.selectedRoleIds.length >= 2) {
    return { label: '去比较这些职业', stage: 'compare' };
  }
  return { label: '再选一个职业', stage: 'explore' };
}

export function TaskLine({ onRegenerate }: { onRegenerate?: () => void }) {
  const { workspace, stage, navigateStage } = useWorkspace();
  if (!workspace) return null;
  const suggestion = nextSuggestion(workspace, stage);
  const selectedNames = workspace.selectedRoleIds
    .map((roleId) => getRole(roleId)?.displayName ?? roleId)
    .slice(0, 3);

  return (
    <div className="tl-taskline">
      <div className="tl-taskline-copy">
        <span className="tl-kicker">当前任务</span>
        <p>{workspace.activeTask.narrative}</p>
        <div className="tl-taskline-meta">
          <span>{selectedNames.length > 0 ? `已保留：${selectedNames.join('、')}${workspace.selectedRoleIds.length > 3 ? '…' : ''}` : '还没有保留职业'}</span>
          <span className="tl-dot-sep">·</span>
          <span>{workspace.comparisonRoleIds.length} 个在比较</span>
          {workspace.savedFindings.length > 0 ? (
            <>
              <span className="tl-dot-sep">·</span>
              <span>决策依据已保存</span>
            </>
          ) : null}
        </div>
      </div>
      <div className="tl-taskline-actions">
        {onRegenerate ? (
          <button type="button" className="tl-button tl-button--quiet" onClick={onRegenerate}>
            更新当前界面
          </button>
        ) : null}
        {suggestion.stage === stage ? (
          <span className="tl-next-hint">{suggestion.label}</span>
        ) : (
          <button
            type="button"
            className="tl-button tl-button--quiet"
            onClick={() => navigateStage(suggestion.stage)}
          >
            {suggestion.label} →
          </button>
        )}
      </div>
    </div>
  );
}

export function ToastView() {
  const { toast, dismissToast } = useWorkspace();
  if (!toast) return null;
  return (
    <div className={`tl-toast tl-toast--${toast.tone}`} role="status">
      <span>{toast.message}</span>
      <button type="button" onClick={dismissToast} aria-label="关闭提示">
        ×
      </button>
    </div>
  );
}
