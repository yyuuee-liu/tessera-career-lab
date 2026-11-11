import { describe, expect, it, vi } from 'vitest';
import { createInitialWorkspace } from '@tessera/protocol';
import type { WorkspaceState } from '@tessera/protocol';
import { applyWorkspaceAction } from '../src/reducer';
import { createWorkspaceStore } from '../src/store';
import { startSurfaceSync, type SurfaceBinding, type SurfaceDataModel } from '../src/surface-sync';

class FakeDataModel implements SurfaceDataModel {
  data: Record<string, unknown> = {};
  setSpy = vi.fn();
  private listeners = new Map<string, Set<(value: unknown) => void>>();

  get(path: string): unknown {
    return path
      .split('/')
      .filter(Boolean)
      .reduce<unknown>((current, segment) => {
        if (current && typeof current === 'object') {
          return (current as Record<string, unknown>)[segment];
        }
        return undefined;
      }, this.data);
  }

  set(path: string, value: unknown): unknown {
    this.setSpy(path, value);
    const segments = path.split('/').filter(Boolean);
    let cursor: Record<string, unknown> = this.data;
    for (let index = 0; index < segments.length - 1; index += 1) {
      const segment = segments[index];
      if (!cursor[segment] || typeof cursor[segment] !== 'object') cursor[segment] = {};
      cursor = cursor[segment] as Record<string, unknown>;
    }
    cursor[segments[segments.length - 1]] = value;
    this.notify(path, value);
    return this;
  }

  subscribe(path: string, onChange: (value: unknown) => void): { unsubscribe(): void } {
    const set = this.listeners.get(path) ?? new Set();
    set.add(onChange);
    this.listeners.set(path, set);
    return {
      unsubscribe: () => {
        set.delete(onChange);
      },
    };
  }

  private notify(path: string, value: unknown): void {
    for (const [subscribedPath, listeners] of this.listeners) {
      if (subscribedPath === path || subscribedPath === '/' || path.startsWith(`${subscribedPath}/`)) {
        for (const listener of listeners) listener(this.get(subscribedPath));
      }
    }
  }
}

const preferencesBinding: SurfaceBinding = {
  path: '/preferences/region',
  read: (workspace) => workspace.preferences.region,
  write: (workspace, value) =>
    typeof value === 'string'
      ? { ...workspace, preferences: { ...workspace.preferences, region: value } }
      : workspace,
};

function createFixture(initial?: Partial<WorkspaceState>) {
  const workspace = { ...createInitialWorkspace('2026-11-11T00:00:00.000Z'), ...initial };
  if (initial?.preferences) {
    workspace.preferences = { ...createInitialWorkspace().preferences, ...initial.preferences };
  }
  const store = createWorkspaceStore(workspace);
  const dataModel = new FakeDataModel();
  const events: Array<{ direction: string; path: string; value: unknown }> = [];
  const sync = startSurfaceSync({
    store,
    surfaceId: 'explore-main',
    dataModel,
    bindings: [preferencesBinding],
    onEvent: (event) => events.push(event),
  });
  return { store, dataModel, sync, events };
}

describe('Workspace State <-> A2UI surface sync', () => {
  it('seeds a bound surface path from the workspace', () => {
    const { dataModel, sync } = createFixture({
      preferences: {
        region: '上海',
        workStyle: '',
        contentFocus: '',
        learningInvestment: '',
        incomeImportance: '',
        unknowns: [],
      },
    });
    sync.start();
    expect(dataModel.get('/preferences/region')).toBe('上海');
  });

  it('writes surface edits into the workspace with the surface origin', () => {
    const { store, dataModel, sync, events } = createFixture();
    sync.start();

    dataModel.set('/preferences/region', '深圳');

    expect(store.getState().workspace.preferences.region).toBe('深圳');
    expect(store.getState().lastMutation?.origin).toBe('surface:explore-main');
    expect(store.getState().revision).toBe(1);
    expect(events).toContainEqual({
      direction: 'from-surface',
      origin: 'surface:explore-main',
      path: '/preferences/region',
      value: '深圳',
    });
  });

  it('pushes workspace changes made by another origin into the surface', () => {
    const { store, dataModel, sync } = createFixture();
    sync.start();

    store.getState().mutate(
      (workspace) => ({ ...workspace, preferences: { ...workspace.preferences, region: '远程' } }),
      { origin: 'server', reason: 'agent:update_preference' },
    );

    expect(dataModel.get('/preferences/region')).toBe('远程');
  });

  it('does not echo a surface edit back into the same surface', () => {
    const { dataModel, sync } = createFixture();
    sync.start();
    dataModel.setSpy.mockClear();

    dataModel.set('/preferences/region', '北京');

    // One set from the user, no follow-up write from the store subscription.
    expect(dataModel.setSpy).toHaveBeenCalledTimes(1);
  });

  it('ignores unbound surface paths', () => {
    const { store, dataModel, sync } = createFixture();
    sync.start();
    const before = store.getState().revision;

    dataModel.set('/ui/status', '局部状态');

    expect(store.getState().revision).toBe(before);
  });

  it('stops syncing after dispose', () => {
    const { store, dataModel, sync } = createFixture();
    sync.start();
    sync.dispose();
    const before = store.getState().revision;

    dataModel.set('/preferences/region', '广州');
    expect(store.getState().revision).toBe(before);

    store.getState().mutate(
      (workspace) => ({ ...workspace, preferences: { ...workspace.preferences, region: '杭州' } }),
      { origin: 'server', reason: 'after-dispose' },
    );

    expect(dataModel.get('/preferences/region')).toBe('广州');
  });
});

describe('applyWorkspaceAction', () => {
  const base = createInitialWorkspace('2026-11-11T00:00:00.000Z');

  it('adds a role to the comparison set once', () => {
    const first = applyWorkspaceAction(base, {
      name: 'add_to_compare',
      context: { roleId: 'role-ta' },
      at: '2026-11-11T00:00:01.000Z',
    });
    const second = applyWorkspaceAction(first.workspace, {
      name: 'add_to_compare',
      context: { roleId: 'role-ta' },
      at: '2026-11-11T00:00:02.000Z',
    });

    expect(first.changed).toBe(true);
    expect(first.workspace.comparisonRoleIds).toEqual(['role-ta']);
    expect(first.workspace.selectedRoleIds).toEqual(['role-ta']);
    expect(second.changed).toBe(false);
  });

  it('rejects an unknown preference key', () => {
    const result = applyWorkspaceAction(base, {
      name: 'update_preference',
      context: { key: 'salary', value: '30k' },
      at: '2026-11-11T00:00:01.000Z',
    });
    expect(result.changed).toBe(false);
    expect(result.workspace).toBe(base);
  });

  it('leaves server-owned actions untouched', () => {
    const result = applyWorkspaceAction(base, {
      name: 'generate_plan',
      context: { roleId: 'role-ta' },
      at: '2026-11-11T00:00:01.000Z',
    });
    expect(result.changed).toBe(false);
  });
});
