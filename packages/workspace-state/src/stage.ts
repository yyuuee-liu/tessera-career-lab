import type { StageId, WorkspaceState } from '@tessera/protocol';
import { stageFingerprint } from '@tessera/protocol';

export type StageStatus = 'empty' | 'ready' | 'stale';

export interface StageView {
  stage: StageId;
  status: StageStatus;
  fingerprint: string;
  hint: string;
}

export function stageHasInput(workspace: WorkspaceState, stage: StageId): boolean {
  switch (stage) {
    case 'explore':
      return Boolean(workspace.focusedRoleId) || workspace.selectedRoleIds.length > 0;
    case 'compare':
      return workspace.comparisonRoleIds.length >= 2;
    case 'decide':
      return workspace.comparisonRoleIds.length >= 1;
    case 'prepare':
      return Boolean(workspace.targetRoleId);
  }
}

export function stageHint(workspace: WorkspaceState, stage: StageId): string {
  switch (stage) {
    case 'explore':
      return workspace.selectedRoleIds.length > 0
        ? `${workspace.selectedRoleIds.length} 个职业`
        : '未开始';
    case 'compare':
      return `${workspace.comparisonRoleIds.length}/4`;
    case 'decide':
      if (workspace.savedFindings.length > 0) return '已保存依据';
      return workspace.comparisonRoleIds.length > 0 ? '偏好待补充' : '未开始';
    case 'prepare': {
      if (!workspace.targetRoleId) return '未开始';
      const items = workspace.preparationItems.filter((item) => item.roleId === workspace.targetRoleId);
      if (items.length === 0) return '待生成';
      const done = items.filter((item) => item.done).length;
      return `${done}/${items.length}`;
    }
  }
}

export function getStageView(workspace: WorkspaceState, stage: StageId): StageView {
  const fingerprint = stageFingerprint(workspace, stage);
  const builtFrom = workspace.stageMeta[stage]?.builtFrom ?? null;

  let status: StageStatus;
  if (!stageHasInput(workspace, stage)) status = 'empty';
  else if (builtFrom && builtFrom !== fingerprint) status = 'stale';
  else status = 'ready';

  return { stage, status, fingerprint, hint: stageHint(workspace, stage) };
}

export function getStageViews(workspace: WorkspaceState, stages: readonly StageId[]): StageView[] {
  return stages.map((stage) => getStageView(workspace, stage));
}

/**
 * True when a response belongs to the surface generation currently on screen.
 * Older responses are logged and dropped rather than applied to a newer view.
 */
export function isCurrentSurfaceEpoch(currentEpoch: number, responseEpoch: number): boolean {
  return currentEpoch === responseEpoch;
}
