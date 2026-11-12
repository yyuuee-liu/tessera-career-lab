import { useCallback, useEffect, useState } from 'react';
import type { ActionPayload } from '@a2ui/web_core/v0_9';
import { buildPreparationSeed } from '@tessera/career-data';
import type { StageId } from '@tessera/protocol';
import { StageRail, TaskLine, ToastView, TopBar } from './shell';
import { STAGE_COMPONENTS } from './stages';
import { useWorkspace } from './workspace-context';
import { WorkbenchDrawer } from './WorkbenchDrawer';
import { AgentComposer } from './AgentComposer';
import { TaskContextDrawer } from './TaskContextDrawer';

export function WorkspacePage() {
  const { workspace, store, stage, dispatchA2uiAction, navigateStage, surfaceNonce } = useWorkspace();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [surfaceEpoch, setSurfaceEpoch] = useState(0);

  const targetRoleId =
    workspace?.targetRoleId ?? workspace?.focusedRoleId ?? workspace?.comparisonRoleIds[0] ?? null;
  const prepCount = workspace?.preparationItems.length ?? 0;

  useEffect(() => {
    if (!workspace || !store || !targetRoleId) return;
    const forTarget = workspace.preparationItems.filter((item) => item.roleId === targetRoleId);
    if (forTarget.length > 0) return;
    const seed = buildPreparationSeed(targetRoleId);
    if (seed.length === 0) return;
    store.getState().mutate(
      (current) => ({
        ...current,
        preparationItems: [
          ...current.preparationItems.filter((item) => item.roleId !== targetRoleId),
          ...seed,
        ],
        updatedAt: new Date().toISOString(),
      }),
      { origin: 'app-shell', reason: 'seed-preparation' },
    );
  }, [workspace, store, targetRoleId, prepCount]);

  const markBuilt = useCallback(
    (builtStage: StageId, fingerprint: string) => {
      if (!store) return;
      store.getState().mutate(
        (current) => {
          if (current.stageMeta[builtStage]?.builtFrom === fingerprint) return current;
          return {
            ...current,
            stageMeta: {
              ...current.stageMeta,
              [builtStage]: {
                builtFrom: fingerprint,
                lastVisitedAt: new Date().toISOString(),
              },
            },
            updatedAt: new Date().toISOString(),
          };
        },
        { origin: 'app-shell', reason: 'surface-built' },
      );
    },
    [store],
  );

  const handleAction = useCallback(
    (action: ActionPayload, epoch: number) => {
      void dispatchA2uiAction(action, epoch);
    },
    [dispatchA2uiAction],
  );

  const regenerate = useCallback(() => {
    setSurfaceEpoch((value) => value + 1);
  }, []);

  if (!workspace) {
    return (
      <div className="tl-workspace-page">
        <TopBar onOpenWorkbench={() => setDrawerOpen(true)} />
        <main className="tl-workspace-main">
          <div className="tl-card tl-boot-card">
            <div className="tl-skeleton-line tl-skeleton-line--lg" />
            <div className="tl-skeleton-line" />
          </div>
        </main>
      </div>
    );
  }

  const StageView = STAGE_COMPONENTS[stage];

  return (
    <div className="tl-workspace-page">
      <TopBar onOpenWorkbench={() => setDrawerOpen(true)} />
      <main className="tl-workspace-main">
        <div className="tl-workspace-head">
          <TaskLine />
          <div className="tl-workspace-head-actions">
            <button type="button" className="tl-button tl-button--quiet" onClick={() => setContextOpen(true)}>
              上下文与依据
            </button>
          </div>
        </div>

        <AgentComposer onOpenContext={() => setContextOpen(true)} />

        <StageRail onSelect={(next) => navigateStage(next)} />

        <StageView
          surfaceEpoch={surfaceEpoch + surfaceNonce}
          onAction={handleAction}
          onBuilt={markBuilt}
          onRegenerate={regenerate}
        />

        <div className="tl-workspace-footer-note">
          <span>Workspace 状态会自动保存在本浏览器。</span>
          <button type="button" className="tl-text-button" onClick={() => setDrawerOpen(true)}>
            查看已保留的信息与阶段进度 →
          </button>
        </div>
      </main>

      <WorkbenchDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <TaskContextDrawer open={contextOpen} onClose={() => setContextOpen(false)} />
      <ToastView />
    </div>
  );
}
