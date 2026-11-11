import type { RoutedIntent, WorkspaceState } from '@tessera/protocol';
import { listRoles } from '@tessera/career-data';

function isAscii(value: string): boolean {
  return /^[\x00-\x7F]+$/.test(value);
}

function aliasMatches(text: string, alias: string): boolean {
  const needle = alias.trim().toLowerCase();
  if (!needle) return false;
  if (isAscii(needle) && needle.length <= 3) {
    return new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(
      text,
    );
  }
  return text.includes(needle);
}

function matchRoles(text: string): string[] {
  const lower = text.toLowerCase();
  const matches: Array<{ roleId: string; length: number }> = [];

  for (const role of listRoles()) {
    const names = [role.displayName, ...role.aliases];
    const matched = names.filter((name) => aliasMatches(lower, name));
    if (matched.length > 0) {
      const length = Math.max(...matched.map((name) => name.length));
      matches.push({ roleId: role.roleId, length });
    }
  }

  return matches
    .sort((a, b) => b.length - a.length)
    .map((match) => match.roleId)
    .filter((roleId, index, all) => all.indexOf(roleId) === index)
    .slice(0, 4);
}

function stageForRoles(roleIds: string[], workspace: WorkspaceState): string[] {
  if (roleIds.length > 0) return roleIds;
  return workspace.comparisonRoleIds.length > 0
    ? workspace.comparisonRoleIds
    : workspace.focusedRoleId
      ? [workspace.focusedRoleId]
      : [];
}

/**
 * Deterministic Phase 1 intent router. It is intentionally simple and shows
 * its result in the UI; Phase 2 can replace it with an LLM behind the same
 * RoutedIntent contract.
 */
export function routeIntent(text: string, workspace: WorkspaceState): RoutedIntent {
  const narrative = text.trim();
  const lower = narrative.toLowerCase();
  const roleIds = matchRoles(narrative);
  const has = (pattern: RegExp) => pattern.test(narrative);

  if (!narrative) {
    return {
      kind: 'clarify',
      stage: workspace.activeStage,
      narrative,
      confidence: 'low',
      clarification: '你可以直接说：了解技术美术、比较两个职业，或准备某个岗位。',
    };
  }

  if (has(/继续|回到|上次|刚才|接着/)) {
    return {
      kind: 'resume',
      stage: workspace.activeStage,
      narrative,
      confidence: 'high',
    };
  }

  if (has(/准备|面试|清单|作品集|求职|学习计划/)) {
    const targetRoleId =
      roleIds[0] ??
      workspace.targetRoleId ??
      workspace.focusedRoleId ??
      workspace.comparisonRoleIds[0] ??
      undefined;
    return {
      kind: 'prepare',
      stage: 'prepare',
      roleIds: targetRoleId ? [targetRoleId] : [],
      targetRoleId,
      narrative,
      confidence: 'high',
    };
  }

  if (has(/决策|决定|选择|挑选|更适合|偏好|看重|权衡|该选|哪个好/)) {
    const next = stageForRoles(roleIds, workspace);
    return {
      kind: 'decide',
      stage: 'decide',
      roleIds: next,
      roleMode: roleIds.length >= 2 ? 'replace' : 'add',
      narrative,
      confidence: roleIds.length > 0 || next.length > 0 ? 'high' : 'low',
      ...(roleIds.length === 0 && next.length === 0
        ? { clarification: '先告诉我想比较或决策的职业，例如“技术美术还是游戏策划”。' }
        : {}),
    };
  }

  if (has(/比较|对比|vs|versus|差异|区别|还是/)) {
    const next = roleIds.length >= 2 ? roleIds : stageForRoles(roleIds, workspace);
    return {
      kind: 'compare',
      stage: 'compare',
      roleIds: next,
      roleMode: roleIds.length >= 2 ? 'replace' : 'add',
      narrative,
      confidence: next.length >= 2 ? 'high' : 'low',
      ...(next.length < 2
        ? { clarification: '比较需要至少两个职业，例如“比较技术美术和游戏策划”。' }
        : {}),
    };
  }

  if (roleIds.length === 1 || has(/了解|是什么|做什么|职责|探索|看看|介绍/)) {
    return {
      kind: 'explore',
      stage: 'explore',
      roleIds: roleIds.slice(0, 1),
      roleMode: 'add',
      narrative,
      confidence: roleIds.length > 0 ? 'high' : 'low',
      ...(roleIds.length === 0
        ? { clarification: '你想了解哪个职业？可以输入职业名称或别名，例如“技术美术”或“TA”。' }
        : {}),
    };
  }

  if (roleIds.length >= 2) {
    return {
      kind: 'compare',
      stage: 'compare',
      roleIds,
      roleMode: 'replace',
      narrative,
      confidence: 'high',
    };
  }

  return {
    kind: 'clarify',
    stage: workspace.activeStage,
    narrative,
    confidence: 'low',
    clarification:
      '我还没确定你的任务。可以直接说：了解技术美术、比较技术美术和游戏策划，或准备技术美术面试。',
  };
}
