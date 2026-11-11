import type { WorkspaceState } from '@tessera/protocol';
import type { WorkspaceStore } from './store';

/**
 * The slice of A2UI's DataModel this bridge needs. Keeping the contract narrow
 * makes the sync logic testable without booting React or a browser.
 */
export interface SurfaceDataModel {
  get(path: string): unknown;
  set(path: string, value: unknown): unknown;
  subscribe(path: string, onChange: (value: unknown) => void): { unsubscribe(): void };
}

export interface SurfaceBinding {
  /** Absolute JSON Pointer inside the surface data model. */
  path: string;
  /** Read the authoritative value from Workspace State. */
  read: (workspace: WorkspaceState) => unknown;
  /** Return the next Workspace State for a user edit made inside the surface. */
  write: (workspace: WorkspaceState, value: unknown) => WorkspaceState;
}

export type SyncDirection = 'to-surface' | 'from-surface';

export interface SyncEvent {
  direction: SyncDirection;
  path: string;
  value: unknown;
  origin: string;
}

export interface StartSurfaceSyncOptions {
  store: WorkspaceStore;
  surfaceId: string;
  dataModel: SurfaceDataModel;
  bindings: readonly SurfaceBinding[];
  onEvent?: (event: SyncEvent) => void;
}

export interface SurfaceSyncHandle {
  /** Seed the surface from Workspace State once, then keep both sides in sync. */
  start(): void;
  dispose(): void;
}

function isEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return false;

  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => isEqual(item, b[index]));
  }

  if (typeof a === 'object' && typeof b === 'object') {
    const aKeys = Object.keys(a as Record<string, unknown>);
    const bKeys = Object.keys(b as Record<string, unknown>);
    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(b, key) &&
        isEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    );
  }

  return false;
}

/**
 * Conflict rule for Phase 0:
 *
 * 1. Workspace State is authoritative for every bound path.
 * 2. A surface may only write paths listed in `bindings`.
 * 3. The writer's origin is recorded with the mutation. A sync loop ignores
 *    mutations that it itself produced, so text input cannot echo forever.
 * 4. Unbound surface state (for example `/ui/expanded`) never reaches the
 *    workspace; Workspace State never overwrites unbound paths.
 */
export function startSurfaceSync(options: StartSurfaceSyncOptions): SurfaceSyncHandle {
  const { store, surfaceId, dataModel, bindings, onEvent } = options;
  const origin = `surface:${surfaceId}`;
  const subscriptions: Array<{ unsubscribe(): void }> = [];
  let pushing = false;
  let started = false;
  let disposed = false;

  function emit(direction: SyncDirection, path: string, value: unknown): void {
    onEvent?.({ direction, path, value, origin });
  }

  function pushWorkspaceToSurface(workspace: WorkspaceState): void {
    if (disposed) return;
    pushing = true;
    try {
      for (const binding of bindings) {
        const next = binding.read(workspace);
        const current = dataModel.get(binding.path);
        if (isEqual(current, next)) continue;
        dataModel.set(binding.path, next);
        emit('to-surface', binding.path, next);
      }
    } finally {
      pushing = false;
    }
  }

  function start(): void {
    if (started || disposed) return;
    started = true;

    const unsubscribeStore = store.subscribe((state, previous) => {
      if (state.revision === previous.revision) return;
      // This surface caused the mutation; writing it back would be an echo.
      if (state.lastMutation?.origin === origin) return;
      pushWorkspaceToSurface(state.workspace);
    });
    subscriptions.push({ unsubscribe: unsubscribeStore });

    for (const binding of bindings) {
      const subscription = dataModel.subscribe(binding.path, (value) => {
        if (disposed || pushing) return;
        // A missing path yields `undefined` before the first seed. Do not let
        // that erase an existing workspace value.
        if (value === undefined) return;

        const workspace = store.getState().workspace;
        if (isEqual(binding.read(workspace), value)) return;

        store.getState().mutate((current) => binding.write(current, value), {
          origin,
          reason: `surface:${binding.path}`,
        });
        emit('from-surface', binding.path, value);
      });
      subscriptions.push(subscription);
    }

    pushWorkspaceToSurface(store.getState().workspace);
  }

  return {
    start,
    dispose() {
      disposed = true;
      for (const subscription of subscriptions) subscription.unsubscribe();
      subscriptions.length = 0;
    },
  };
}
