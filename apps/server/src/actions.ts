import type {
  A2uiActionRequest,
  A2uiActionResponse,
  A2uiMessage,
} from '@tessera/protocol';
import { ACTION_DEFINITIONS, isActionName, migrateWorkspace } from '@tessera/protocol';
import { applyWorkspaceAction } from '@tessera/workspace-state';
import type { Session } from './session';
import { buildActionMessages } from './surfaces';

function readString(context: Record<string, unknown>, key: string): string | undefined {
  const value = context[key];
  return typeof value === 'string' ? value : undefined;
}

function fail(
  session: Session,
  code: string,
  message: string,
): A2uiActionResponse {
  return {
    ok: false,
    messages: [],
    workspace: session.workspace,
    error: { code, message },
  };
}

/**
 * Mock Agent action endpoint. This is intentionally deterministic: Phase 0
 * verifies the transport and state boundary, not model quality.
 */
export function executeAction(
  session: Session,
  request: A2uiActionRequest,
): A2uiActionResponse {
  // The client is authoritative for Workspace State. Only accept a snapshot
  // that passes the shared structural guard.
  if (request.workspace !== undefined) {
    const migrated = migrateWorkspace(request.workspace);
    if (!Array.isArray(migrated.selectedRoleIds)) {
      return fail(session, 'INVALID_WORKSPACE', 'The workspace snapshot is malformed.');
    }
    session.workspace = migrated;
  }

  if (!isActionName(request.name)) {
    return fail(session, 'UNKNOWN_ACTION', `Action "${request.name}" is not in the whitelist.`);
  }

  const definition = ACTION_DEFINITIONS[request.name];
  if (!definition.implemented) {
    return fail(
      session,
      'ACTION_NOT_IMPLEMENTED',
      `Action "${request.name}" is whitelisted but is not part of the Phase 0 spike.`,
    );
  }

  for (const key of definition.requiredContext) {
    if (readString(request.context, key) === undefined) {
      return fail(session, 'MISSING_CONTEXT', `Action "${request.name}" requires context.${key}.`);
    }
  }

  const result = applyWorkspaceAction(session.workspace, {
    name: request.name,
    context: request.context,
    at: request.timestamp,
  });

  if (!result.changed) {
    // Re-applying an idempotent action is not an error; report the reason so
    // the UI can show why nothing changed.
    const messages: A2uiMessage[] = buildActionMessages(
      session.workspace,
      request.surfaceId,
      `未产生变化：${result.reason}`,
    );
    return { ok: true, messages, workspace: session.workspace };
  }

  session.workspace = result.workspace;

  let status = '';
  switch (request.name) {
    case 'add_to_compare': {
      const roleName = readString(request.context, 'roleName') ?? readString(request.context, 'roleId');
      status = `已加入比较：${roleName}。比较集合现有 ${session.workspace.comparisonRoleIds.length} 个职业。`;
      break;
    }
    case 'select_role': {
      const roleId = readString(request.context, 'roleId');
      status = `已收藏职业：${roleId}。Workspace State 已更新。`;
      break;
    }
    case 'update_preference': {
      const key = readString(request.context, 'key');
      const value = readString(request.context, 'value') ?? '';
      status = `偏好已更新：${key} = ${value || '（空）'}。`;
      break;
    }
    default: {
      status = `Action ${request.name} 已处理。`;
    }
  }

  return {
    ok: true,
    messages: buildActionMessages(session.workspace, request.surfaceId, status),
    workspace: session.workspace,
  };
}
