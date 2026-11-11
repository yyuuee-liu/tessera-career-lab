import type { WorkspaceState } from '@tessera/protocol';
import { createInitialWorkspace } from '@tessera/protocol';

export const WORKSPACE_STORAGE_KEY = 'tessera.career-lab.workspace.v1';

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;

/**
 * Persist only Workspace State — never A2UI surfaces or their data models.
 * Surfaces are disposable projections and are rebuilt after a reload.
 */
export function saveWorkspace(storage: WritableStorage, workspace: WorkspaceState): void {
  storage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspace));
}

/**
 * Best-effort parse. Invalid or older payloads are discarded instead of
 * partially hydrating, which keeps the authoritative state well-formed.
 */
export function loadWorkspace(storage: ReadableStorage): WorkspaceState | null {
  const raw = storage.getItem(WORKSPACE_STORAGE_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<WorkspaceState> | null;
    if (!parsed || parsed.schemaVersion !== 1) return null;
    if (!Array.isArray(parsed.selectedRoleIds)) return null;
    if (!Array.isArray(parsed.comparisonRoleIds)) return null;
    if (!parsed.preferences || typeof parsed.preferences !== 'object') return null;

    return {
      ...createInitialWorkspace(),
      ...parsed,
      preferences: { ...createInitialWorkspace().preferences, ...parsed.preferences },
      constraints: { ...createInitialWorkspace().constraints, ...parsed.constraints },
      activeTask: { ...createInitialWorkspace().activeTask, ...parsed.activeTask },
    } as WorkspaceState;
  } catch {
    return null;
  }
}
