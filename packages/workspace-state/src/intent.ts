import type { RoutedIntent, StageId, WorkspaceState } from '@tessera/protocol';

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function withStage(workspace: WorkspaceState, intent: RoutedIntent, at: string): WorkspaceState {
  const stage: StageId = intent.stage;
  return {
    ...workspace,
    activeStage: stage,
    activeTask: {
      ...workspace.activeTask,
      module: stage,
      intent: intent.kind,
      narrative: intent.narrative || workspace.activeTask.narrative,
      updatedAt: at,
    },
    stageMeta: {
      ...workspace.stageMeta,
      [stage]: { ...workspace.stageMeta[stage], lastVisitedAt: at },
    },
    updatedAt: at,
  };
}

/**
 * Apply a routed intent without clearing unrelated workspace state.
 * Explicit comparison intents can replace the comparison set; everything else
 * is additive. Preferences, saved findings and preparation progress survive.
 */
export function applyRoutedIntent(
  workspace: WorkspaceState,
  intent: RoutedIntent,
  at: string,
): WorkspaceState {
  if (intent.kind === 'clarify') {
    return {
      ...workspace,
      activeTask: {
        ...workspace.activeTask,
        narrative: intent.narrative || workspace.activeTask.narrative,
        updatedAt: at,
      },
      updatedAt: at,
    };
  }

  const roleIds = unique(intent.roleIds ?? []).slice(0, 4);
  let next: WorkspaceState = workspace;

  if (intent.kind === 'compare') {
    const comparison =
      intent.roleMode === 'add'
        ? unique([...workspace.comparisonRoleIds, ...roleIds]).slice(0, 4)
        : roleIds.length > 0
          ? roleIds
          : workspace.comparisonRoleIds;
    next = {
      ...next,
      selectedRoleIds: unique([...next.selectedRoleIds, ...roleIds]),
      comparisonRoleIds: comparison,
      focusedRoleId: next.focusedRoleId ?? comparison[0] ?? roleIds[0] ?? null,
    };
  }

  if (intent.kind === 'explore') {
    const focused = roleIds[0] ?? next.focusedRoleId;
    next = {
      ...next,
      focusedRoleId: focused,
      selectedRoleIds: unique([...next.selectedRoleIds, ...roleIds]),
    };
  }

  if (intent.kind === 'decide') {
    if (roleIds.length >= 2) {
      next = {
        ...next,
        comparisonRoleIds: roleIds,
        selectedRoleIds: unique([...next.selectedRoleIds, ...roleIds]),
        focusedRoleId: next.focusedRoleId ?? roleIds[0] ?? null,
      };
    } else if (roleIds.length === 1 && !next.comparisonRoleIds.includes(roleIds[0])) {
      next = {
        ...next,
        selectedRoleIds: unique([...next.selectedRoleIds, roleIds[0]]),
        comparisonRoleIds: unique([...next.comparisonRoleIds, roleIds[0]]).slice(0, 4),
        focusedRoleId: next.focusedRoleId ?? roleIds[0],
      };
    }
  }

  if (intent.kind === 'prepare') {
    const target = intent.targetRoleId ?? roleIds[0] ?? next.targetRoleId;
    next = {
      ...next,
      targetRoleId: target,
      focusedRoleId: target ?? next.focusedRoleId,
      selectedRoleIds: target ? unique([...next.selectedRoleIds, target]) : next.selectedRoleIds,
    };
  }

  return withStage(next, intent, at);
}
