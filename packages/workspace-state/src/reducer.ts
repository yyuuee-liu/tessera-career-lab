import type { ActionName, WorkspaceState } from '@tessera/protocol';

export interface WorkspaceActionInput {
  name: ActionName;
  context: Record<string, unknown>;
  at: string;
}

export interface ReduceResult {
  workspace: WorkspaceState;
  changed: boolean;
  reason: string;
}

const PREFERENCE_KEYS = ['region', 'workStyle', 'contentFocus'] as const;
type PreferenceKey = (typeof PREFERENCE_KEYS)[number];

function isPreferenceKey(value: unknown): value is PreferenceKey {
  return typeof value === 'string' && (PREFERENCE_KEYS as readonly string[]).includes(value);
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function withUpdate(workspace: WorkspaceState, at: string): WorkspaceState {
  return { ...workspace, updatedAt: at };
}

/**
 * Deterministic, UI-level workspace reducer.
 *
 * Only actions that are safe without an LLM are handled here. Semantic tasks
 * (`change_dimension`, `generate_plan`, ...) belong to the server agent and
 * must not mutate workspace facts locally.
 */
export function applyWorkspaceAction(
  workspace: WorkspaceState,
  action: WorkspaceActionInput,
): ReduceResult {
  const unchanged = (reason: string): ReduceResult => ({ workspace, changed: false, reason });

  switch (action.name) {
    case 'select_role': {
      const roleId = asString(action.context.roleId);
      if (!roleId) return unchanged('select_role: missing roleId');
      if (workspace.selectedRoleIds.includes(roleId)) {
        return unchanged('select_role: already selected');
      }
      return {
        workspace: withUpdate(
          { ...workspace, selectedRoleIds: [...workspace.selectedRoleIds, roleId] },
          action.at,
        ),
        changed: true,
        reason: `select_role:${roleId}`,
      };
    }

    case 'add_to_compare': {
      const roleId = asString(action.context.roleId);
      if (!roleId) return unchanged('add_to_compare: missing roleId');
      if (workspace.comparisonRoleIds.includes(roleId)) {
        return unchanged('add_to_compare: already compared');
      }
      if (workspace.comparisonRoleIds.length >= 4) {
        return unchanged('add_to_compare: comparison set is full (max 4)');
      }
      return {
        workspace: withUpdate(
          {
            ...workspace,
            selectedRoleIds: workspace.selectedRoleIds.includes(roleId)
              ? workspace.selectedRoleIds
              : [...workspace.selectedRoleIds, roleId],
            comparisonRoleIds: [...workspace.comparisonRoleIds, roleId],
          },
          action.at,
        ),
        changed: true,
        reason: `add_to_compare:${roleId}`,
      };
    }

    case 'remove_from_compare': {
      const roleId = asString(action.context.roleId);
      if (!roleId) return unchanged('remove_from_compare: missing roleId');
      if (!workspace.comparisonRoleIds.includes(roleId)) {
        return unchanged('remove_from_compare: not in comparison set');
      }
      return {
        workspace: withUpdate(
          {
            ...workspace,
            comparisonRoleIds: workspace.comparisonRoleIds.filter((id) => id !== roleId),
          },
          action.at,
        ),
        changed: true,
        reason: `remove_from_compare:${roleId}`,
      };
    }

    case 'update_preference': {
      const key = action.context.key;
      const value = asString(action.context.value);
      if (!isPreferenceKey(key)) return unchanged('update_preference: unknown preference key');
      if (value === null) return unchanged('update_preference: value must be a string');
      if (workspace.preferences[key] === value) {
        return unchanged('update_preference: unchanged');
      }
      return {
        workspace: withUpdate(
          {
            ...workspace,
            preferences: { ...workspace.preferences, [key]: value },
          },
          action.at,
        ),
        changed: true,
        reason: `update_preference:${key}`,
      };
    }

    case 'change_dimension':
    case 'generate_plan':
    case 'submit_interview_answer':
      return unchanged(`${action.name}: server-owned action`);

    default: {
      const exhaustive: never = action.name;
      return unchanged(`unhandled action: ${String(exhaustive)}`);
    }
  }
}
