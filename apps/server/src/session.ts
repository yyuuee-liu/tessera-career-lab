import { randomUUID } from 'node:crypto';
import type { A2uiActionResponse, WorkspaceState } from '@tessera/protocol';
import { createInitialWorkspace } from '@tessera/protocol';
import { DEMO_ROLE } from './data';
import { EXPLORE_SURFACE_ID } from './surfaces';

export interface Session {
  id: string;
  roleId: string;
  surfaceId: string;
  workspace: WorkspaceState;
  createdAt: string;
  serverRevision: number;
  processedActions: Map<string, { response: A2uiActionResponse; at: number }>;
  recentActions: Array<{ name: string; at: string; context: Record<string, unknown> }>;
}

const sessions = new Map<string, Session>();

export function createSession(): Session {
  const createdAt = new Date().toISOString();
  const workspace = createInitialWorkspace(createdAt);
  workspace.activeTask = {
    module: 'explore',
    intent: 'explore_role',
    surfaceId: EXPLORE_SURFACE_ID,
    narrative: '探索一个职业，看看它是否值得继续了解。',
    updatedAt: createdAt,
  };

  const session: Session = {
    id: randomUUID(),
    roleId: DEMO_ROLE.id,
    surfaceId: EXPLORE_SURFACE_ID,
    workspace,
    createdAt,
    serverRevision: 0,
    processedActions: new Map(),
    recentActions: [],
  };
  sessions.set(session.id, session);
  return session;
}

export function getSession(sessionId: string | undefined): Session | undefined {
  if (!sessionId) return undefined;
  return sessions.get(sessionId);
}

export function listSessionCount(): number {
  return sessions.size;
}
