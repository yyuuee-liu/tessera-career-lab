import { createStore, type StoreApi } from 'zustand/vanilla';
import type { WorkspaceState } from '@tessera/protocol';
import { applyWorkspaceAction, type ReduceResult, type WorkspaceActionInput } from './reducer';

export interface MutationMeta {
  /** `surface:<id>`, `server`, `app-shell`, ... */
  origin: string;
  reason: string;
}

export interface MutationRecord extends MutationMeta {
  at: string;
}

export interface WorkspaceStoreState {
  workspace: WorkspaceState;
  /** Monotonic counter used to distinguish real changes from snapshots. */
  revision: number;
  lastMutation: MutationRecord | null;
  applyAction(action: WorkspaceActionInput, meta: MutationMeta): ReduceResult;
  mutate(fn: (workspace: WorkspaceState) => WorkspaceState, meta: MutationMeta): boolean;
  replace(workspace: WorkspaceState, meta: MutationMeta): boolean;
  reset(workspace: WorkspaceState, meta: MutationMeta): void;
}

export type WorkspaceStore = StoreApi<WorkspaceStoreState>;

function now(): string {
  return new Date().toISOString();
}

function workspaceEquals(a: WorkspaceState, b: WorkspaceState): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

export function createWorkspaceStore(initial: WorkspaceState): WorkspaceStore {
  return createStore<WorkspaceStoreState>((set, get) => ({
    workspace: initial,
    revision: 0,
    lastMutation: null,

    applyAction(action, meta) {
      const result = applyWorkspaceAction(get().workspace, action);
      if (result.changed) {
        set((state) => ({
          workspace: result.workspace,
          revision: state.revision + 1,
          lastMutation: { ...meta, reason: result.reason, at: action.at },
        }));
      }
      return result;
    },

    mutate(fn, meta) {
      const current = get().workspace;
      const next = fn(current);
      if (workspaceEquals(current, next)) return false;
      set((state) => ({
        workspace: next,
        revision: state.revision + 1,
        lastMutation: { ...meta, at: now() },
      }));
      return true;
    },

    replace(workspace, meta) {
      if (workspaceEquals(get().workspace, workspace)) return false;
      set((state) => ({
        workspace,
        revision: state.revision + 1,
        lastMutation: { ...meta, at: now() },
      }));
      return true;
    },

    reset(workspace, meta) {
      set((state) => ({
        workspace,
        revision: state.revision + 1,
        lastMutation: { ...meta, at: now() },
      }));
    },
  }));
}
