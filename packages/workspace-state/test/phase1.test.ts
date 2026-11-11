import { describe, expect, it } from 'vitest';
import {
  createInitialWorkspace,
  migrateWorkspace,
  stageFingerprint,
  type WorkspaceState,
} from '@tessera/protocol';
import { ActionQueue } from '../src/action-queue';
import { applyRoutedIntent } from '../src/intent';
import { applyWorkspaceAction } from '../src/reducer';
import { createWorkspaceStore } from '../src/store';
import { getStageView, isCurrentSurfaceEpoch } from '../src/stage';

function action(name: Parameters<typeof applyWorkspaceAction>[1]['name'], context: Record<string, unknown> = {}) {
  return { name, context, at: '2026-11-11T12:00:00.000Z' };
}

describe('Phase 1 stage model', () => {
  it('migrates a Phase 0 workspace without losing roles or preferences', () => {
    const migrated = migrateWorkspace({
      schemaVersion: 1,
      selectedRoleIds: ['technical-artist'],
      comparisonRoleIds: ['technical-artist', 'game-designer'],
      comparisonDimensions: ['responsibilities', 'skills'],
      preferences: { region: '上海', workStyle: '', contentFocus: '' },
      constraints: { mustHave: [], avoid: [] },
      savedFindings: [],
      preparationItems: [],
      interviewAttempts: [],
      activeTask: { module: 'compare', intent: 'compare_roles', surfaceId: null },
      updatedAt: '2026-11-11T00:00:00.000Z',
    });

    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.selectedRoleIds).toEqual(['technical-artist']);
    expect(migrated.preferences.region).toBe('上海');
    expect(migrated.activeStage).toBe('compare');
    expect(migrated.stageMeta.decide.builtFrom).toBeNull();
  });

  it('marks downstream stages stale without deleting saved output', () => {
    let workspace = createInitialWorkspace('2026-11-11T00:00:00.000Z');
    workspace = applyWorkspaceAction(workspace, action('set_comparison_roles', {
      roleIds: ['technical-artist', 'game-designer'],
    })).workspace;
    workspace = applyWorkspaceAction(workspace, action('update_preference', {
      key: 'contentFocus',
      value: '工具',
    })).workspace;

    const builtFrom = stageFingerprint(workspace, 'decide');
    workspace = {
      ...workspace,
      savedFindings: [
        {
          id: 'finding-1',
          module: 'decide',
          title: '当前选择依据',
          body: '保留我写下的判断。',
          sourceIds: [],
          createdAt: '2026-11-11T00:00:00.000Z',
        },
      ],
      stageMeta: {
        ...workspace.stageMeta,
        decide: { builtFrom, lastVisitedAt: '2026-11-11T00:00:00.000Z' },
      },
    };

    expect(getStageView(workspace, 'decide').status).toBe('ready');

    workspace = applyWorkspaceAction(workspace, action('remove_from_compare', {
      roleId: 'game-designer',
    })).workspace;

    expect(getStageView(workspace, 'decide').status).toBe('stale');
    expect(workspace.savedFindings).toHaveLength(1);
  });

  it('keeps empty stages enterable instead of locking them', () => {
    const workspace = createInitialWorkspace('2026-11-11T00:00:00.000Z');
    expect(getStageView(workspace, 'prepare').status).toBe('empty');
    const staged = applyWorkspaceAction(workspace, action('set_stage', { stage: 'prepare' })).workspace;
    expect(staged.activeStage).toBe('prepare');
    expect(staged.activeTask.module).toBe('prepare');
  });

  it('deduplicates comparison roles and caps the set at four', () => {
    const result = applyWorkspaceAction(createInitialWorkspace(), action('set_comparison_roles', {
      roleIds: ['a', 'a', 'b', 'c', 'd', 'e'],
    }));
    expect(result.workspace.comparisonRoleIds).toEqual(['a', 'b', 'c', 'd']);
  });

  it('drops stale surface epochs and serializes actions', async () => {
    expect(isCurrentSurfaceEpoch(4, 3)).toBe(false);
    expect(isCurrentSurfaceEpoch(4, 4)).toBe(true);

    const queue = new ActionQueue();
    const order: string[] = [];
    const first = queue.enqueue(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      order.push('first');
      return 1;
    });
    const second = queue.enqueue(async () => {
      order.push('second');
      return 2;
    });

    expect(await first).toBe(1);
    expect(await second).toBe(2);
    expect(order).toEqual(['first', 'second']);
  });

  it('routes an explicit compare intent without clearing saved findings', () => {
    const base = createInitialWorkspace('2026-11-11T00:00:00.000Z');
    const withFinding = {
      ...base,
      savedFindings: [
        {
          id: 'finding-1',
          module: 'decide' as const,
          title: '已有依据',
          body: '不要被清空。',
          sourceIds: [],
          createdAt: '2026-11-11T00:00:00.000Z',
        },
      ],
    };
    const routed = applyRoutedIntent(
      withFinding,
      {
        kind: 'compare',
        stage: 'compare',
        roleIds: ['technical-artist', 'game-designer'],
        roleMode: 'replace',
        narrative: '比较技术美术和游戏策划',
        confidence: 'high',
      },
      '2026-11-11T01:00:00.000Z',
    );

    expect(routed.activeStage).toBe('compare');
    expect(routed.comparisonRoleIds).toEqual(['technical-artist', 'game-designer']);
    expect(routed.selectedRoleIds).toEqual(['technical-artist', 'game-designer']);
    expect(routed.savedFindings).toHaveLength(1);
    expect(routed.activeTask.narrative).toBe('比较技术美术和游戏策划');
  });

  it('routes prepare intent to a target role', () => {
    const routed = applyRoutedIntent(
      createInitialWorkspace(),
      {
        kind: 'prepare',
        stage: 'prepare',
        roleIds: ['technical-artist'],
        targetRoleId: 'technical-artist',
        narrative: '帮我准备技术美术面试',
        confidence: 'high',
      },
      '2026-11-11T01:00:00.000Z',
    );
    expect(routed.activeStage).toBe('prepare');
    expect(routed.targetRoleId).toBe('technical-artist');
    expect(routed.selectedRoleIds).toEqual(['technical-artist']);
  });

  it('keeps duplicate add_to_compare idempotent', () => {
    const store = createWorkspaceStore(createInitialWorkspace());
    store.getState().applyAction(action('add_to_compare', { roleId: 'technical-artist' }), {
      origin: 'app-shell',
      reason: 'test',
    });
    store.getState().applyAction(action('add_to_compare', { roleId: 'technical-artist' }), {
      origin: 'app-shell',
      reason: 'test',
    });
    expect(store.getState().workspace.comparisonRoleIds).toEqual(['technical-artist']);
    expect(store.getState().revision).toBe(1);
  });
});
