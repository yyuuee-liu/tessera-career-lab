import type {
  ActionName,
  ComparisonDimension,
  SavedFinding,
  StageId,
  WorkspaceState,
} from '@tessera/protocol';
import { isStageId } from '@tessera/protocol';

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

const PREFERENCE_KEYS = [
  'region',
  'workStyle',
  'contentFocus',
  'learningInvestment',
  'incomeImportance',
] as const;
type PreferenceKey = (typeof PREFERENCE_KEYS)[number];

const DIMENSIONS: ComparisonDimension[] = [
  'responsibilities',
  'skills',
  'deliverables',
  'growth',
  'evidence',
];

function isPreferenceKey(value: unknown): value is PreferenceKey {
  return typeof value === 'string' && (PREFERENCE_KEYS as readonly string[]).includes(value);
}

function isDimension(value: unknown): value is ComparisonDimension {
  return typeof value === 'string' && (DIMENSIONS as readonly string[]).includes(value);
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function asStringArray(value: unknown): string[] | null {
  if (typeof value === 'string') return value.trim() ? [value.trim()] : [];
  if (!Array.isArray(value)) return null;
  return value.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean);
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function touch(workspace: WorkspaceState, at: string, patch: Partial<WorkspaceState>): WorkspaceState {
  const activeTask = patch.activeTask ?? workspace.activeTask;
  return {
    ...workspace,
    ...patch,
    updatedAt: at,
    activeTask: { ...activeTask, updatedAt: at },
  };
}

function applyStage(workspace: WorkspaceState, stage: StageId, at: string): WorkspaceState {
  if (workspace.activeStage === stage) return workspace;
  return touch(workspace, at, {
    activeStage: stage,
    activeTask: {
      ...workspace.activeTask,
      module: stage,
      updatedAt: at,
    },
    stageMeta: {
      ...workspace.stageMeta,
      [stage]: { ...workspace.stageMeta[stage], lastVisitedAt: at },
    },
  });
}

/**
 * Deterministic, UI-level workspace reducer.
 *
 * Semantic analysis stays on the mock agent; this reducer owns user choices and
 * their direct consequences. Every action is idempotent where it makes sense,
 * so duplicate clicks and retries cannot corrupt the workspace.
 */
export function applyWorkspaceAction(
  workspace: WorkspaceState,
  action: WorkspaceActionInput,
): ReduceResult {
  const unchanged = (reason: string): ReduceResult => ({ workspace, changed: false, reason });

  switch (action.name) {
    case 'select_role':
    case 'focus_role': {
      const roleId = asString(action.context.roleId);
      if (!roleId) return unchanged(`${action.name}: missing roleId`);
      const alreadySelected = workspace.selectedRoleIds.includes(roleId);
      const alreadyFocused = workspace.focusedRoleId === roleId;
      if (alreadySelected && alreadyFocused) return unchanged(`${action.name}: already active`);

      return {
        workspace: touch(workspace, action.at, {
          focusedRoleId: roleId,
          selectedRoleIds: alreadySelected
            ? workspace.selectedRoleIds
            : [...workspace.selectedRoleIds, roleId],
        }),
        changed: true,
        reason: `${action.name}:${roleId}`,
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
        workspace: touch(workspace, action.at, {
          focusedRoleId: workspace.focusedRoleId ?? roleId,
          selectedRoleIds: workspace.selectedRoleIds.includes(roleId)
            ? workspace.selectedRoleIds
            : [...workspace.selectedRoleIds, roleId],
          comparisonRoleIds: [...workspace.comparisonRoleIds, roleId],
        }),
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
        workspace: touch(workspace, action.at, {
          comparisonRoleIds: workspace.comparisonRoleIds.filter((id) => id !== roleId),
        }),
        changed: true,
        reason: `remove_from_compare:${roleId}`,
      };
    }

    case 'set_comparison_roles': {
      const roleIds = asStringArray(action.context.roleIds);
      if (roleIds === null) return unchanged('set_comparison_roles: missing roleIds');
      const next = unique(roleIds).slice(0, 4);
      if (
        next.length === workspace.comparisonRoleIds.length &&
        next.every((roleId, index) => workspace.comparisonRoleIds[index] === roleId)
      ) {
        return unchanged('set_comparison_roles: unchanged');
      }
      return {
        workspace: touch(workspace, action.at, {
          comparisonRoleIds: next,
          selectedRoleIds: unique([...workspace.selectedRoleIds, ...next]),
          focusedRoleId: workspace.focusedRoleId ?? next[0] ?? null,
        }),
        changed: true,
        reason: `set_comparison_roles:${next.join(',')}`,
      };
    }

    case 'change_dimension': {
      const dimensions = asStringArray(action.context.dimensions);
      let next: ComparisonDimension[];

      if (dimensions) {
        next = dimensions.filter(isDimension);
      } else {
        const dimension = action.context.dimension;
        if (!isDimension(dimension)) return unchanged('change_dimension: unknown dimension');
        next = workspace.comparisonDimensions.includes(dimension)
          ? workspace.comparisonDimensions.filter((item) => item !== dimension)
          : [...workspace.comparisonDimensions, dimension];
      }

      if (next.length === 0) next = ['responsibilities'];
      if (
        next.length === workspace.comparisonDimensions.length &&
        next.every((dimension, index) => workspace.comparisonDimensions[index] === dimension)
      ) {
        return unchanged('change_dimension: unchanged');
      }

      return {
        workspace: touch(workspace, action.at, { comparisonDimensions: next }),
        changed: true,
        reason: `change_dimension:${next.join(',')}`,
      };
    }

    case 'set_stage':
    case 'navigate_stage': {
      const stage = action.context.stage;
      if (!isStageId(stage)) return unchanged(`${action.name}: unknown stage`);
      if (workspace.activeStage === stage) return unchanged(`${action.name}: already active`);
      return {
        workspace: applyStage(workspace, stage, action.at),
        changed: true,
        reason: `${action.name}:${stage}`,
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
        workspace: touch(workspace, action.at, {
          preferences: { ...workspace.preferences, [key]: value },
        }),
        changed: true,
        reason: `update_preference:${key}`,
      };
    }

    case 'update_constraints': {
      const key = action.context.key;
      if (key !== 'mustHave' && key !== 'avoid') {
        return unchanged('update_constraints: unknown key');
      }
      const values = asStringArray(action.context.value);
      if (values === null) return unchanged('update_constraints: value must be a string array');
      const next = unique(values);
      const current = workspace.constraints[key];
      if (current.length === next.length && current.every((value, index) => value === next[index])) {
        return unchanged('update_constraints: unchanged');
      }
      return {
        workspace: touch(workspace, action.at, {
          constraints: { ...workspace.constraints, [key]: next },
        }),
        changed: true,
        reason: `update_constraints:${key}`,
      };
    }

    case 'set_target_role': {
      const roleId = asString(action.context.roleId);
      if (!roleId) return unchanged('set_target_role: missing roleId');
      if (workspace.targetRoleId === roleId) return unchanged('set_target_role: unchanged');
      return {
        workspace: touch(workspace, action.at, {
          targetRoleId: roleId,
          focusedRoleId: roleId,
          selectedRoleIds: workspace.selectedRoleIds.includes(roleId)
            ? workspace.selectedRoleIds
            : [...workspace.selectedRoleIds, roleId],
        }),
        changed: true,
        reason: `set_target_role:${roleId}`,
      };
    }

    case 'save_decision_note': {
      const body = asString(action.context.body);
      if (!body || !body.trim()) return unchanged('save_decision_note: empty body');
      const title = asString(action.context.title) ?? '当前选择依据与待调查问题';
      const sourceIds = asStringArray(action.context.sourceIds) ?? [];
      const finding: SavedFinding = {
        id: `finding-${workspace.savedFindings.length + 1}-${Date.parse(action.at) || Date.now()}`,
        module: 'decide',
        title,
        body: body.trim(),
        sourceIds,
        createdAt: action.at,
      };
      return {
        workspace: touch(workspace, action.at, {
          savedFindings: [...workspace.savedFindings, finding],
        }),
        changed: true,
        reason: 'save_decision_note',
      };
    }

    case 'toggle_preparation_item': {
      const itemId = asString(action.context.itemId);
      if (!itemId) return unchanged('toggle_preparation_item: missing itemId');
      if (!workspace.preparationItems.some((item) => item.id === itemId)) {
        return unchanged('toggle_preparation_item: unknown item');
      }
      return {
        workspace: touch(workspace, action.at, {
          preparationItems: workspace.preparationItems.map((item) =>
            item.id === itemId ? { ...item, done: !item.done } : item,
          ),
        }),
        changed: true,
        reason: `toggle_preparation_item:${itemId}`,
      };
    }

    case 'generate_plan':
    case 'submit_interview_answer':
      return unchanged(`${action.name}: server-owned action`);

    default: {
      const exhaustive: never = action.name;
      return unchanged(`unhandled action: ${String(exhaustive)}`);
    }
  }
}
