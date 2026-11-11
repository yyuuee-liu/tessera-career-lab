import type { A2uiActionRequest, A2uiActionResponse } from '@tessera/protocol';
import {
  ACTION_DEFINITIONS,
  isActionName,
  migrateWorkspace,
} from '@tessera/protocol';
import { applyWorkspaceAction } from '@tessera/workspace-state';
import type { Session } from '../session';

function hasContext(context: Record<string, unknown>, key: string): boolean {
  const value = context[key];
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return value !== undefined && value !== null;
}

function cache(
  session: Session,
  actionId: string,
  response: A2uiActionResponse,
): A2uiActionResponse {
  session.processedActions.set(actionId, { response, at: Date.now() });
  if (session.processedActions.size > 300) {
    const oldest = [...session.processedActions.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) session.processedActions.delete(oldest[0]);
  }
  return response;
}

/**
 * Phase 1 action endpoint: idempotent by actionId, monotonic serverRevision,
 * and no hidden business logic beyond the shared reducer.
 */
export function executePhase1Action(
  session: Session,
  request: A2uiActionRequest,
): A2uiActionResponse {
  if (!request.actionId) {
    return {
      ok: false,
      messages: [],
      workspace: session.workspace,
      error: { code: 'MISSING_ACTION_ID', message: 'Phase 1 actions require actionId.' },
    };
  }

  const cached = session.processedActions.get(request.actionId);
  if (cached) {
    return { ...cached.response, deduplicated: true };
  }

  if (!isActionName(request.name)) {
    return cache(session, request.actionId, {
      ok: false,
      messages: [],
      workspace: session.workspace,
      error: { code: 'UNKNOWN_ACTION', message: `Action "${request.name}" is not allowed.` },
    });
  }

  const definition = ACTION_DEFINITIONS[request.name];
  if (!definition.implemented) {
    return cache(session, request.actionId, {
      ok: false,
      messages: [],
      workspace: session.workspace,
      error: {
        code: 'ACTION_NOT_IMPLEMENTED',
        message: `Action "${request.name}" is not implemented in Phase 1.`,
      },
    });
  }

  for (const key of definition.requiredContext) {
    if (!hasContext(request.context, key)) {
      return cache(session, request.actionId, {
        ok: false,
        messages: [],
        workspace: session.workspace,
        error: {
          code: 'MISSING_CONTEXT',
          message: `Action "${request.name}" requires context.${key}.`,
        },
      });
    }
  }

  if (request.workspace) {
    session.workspace = migrateWorkspace(request.workspace);
  }

  const result = applyWorkspaceAction(session.workspace, {
    name: request.name,
    context: request.context,
    at: request.timestamp,
  });

  if (result.changed) {
    session.workspace = result.workspace;
    session.serverRevision += 1;
  }

  session.recentActions.push({
    name: request.name,
    at: request.timestamp,
    context: request.context,
  });
  if (session.recentActions.length > 12) session.recentActions.shift();

  const response: A2uiActionResponse = {
    ok: true,
    messages: [],
    workspace: session.workspace,
    serverRevision: session.serverRevision,
    surfaceEpoch: request.surfaceEpoch,
  };

  return cache(session, request.actionId, response);
}

