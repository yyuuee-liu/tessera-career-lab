import type {
  A2uiActionRequest,
  A2uiActionResponse,
  A2uiMessage,
  WorkspaceState,
} from '@tessera/protocol';

export interface SessionResponse {
  sessionId: string;
  mode: 'mock' | 'live';
  protocolVersion: string;
  catalogId: string;
  surfaceId: string;
  role: { id: string; displayName: string };
  workspace: WorkspaceState;
  messages: A2uiMessage[];
  serverTime: string;
}

async function json<T>(response: Response): Promise<T> {
  const body = (await response.json()) as T & { message?: string };
  if (!response.ok) {
    throw new Error(body.message ?? `HTTP ${response.status}`);
  }
  return body;
}

export async function fetchSession(sessionId?: string): Promise<SessionResponse> {
  const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
  const response = await fetch(`/api/session${query}`, {
    headers: { accept: 'application/json' },
  });
  return json<SessionResponse>(response);
}

export async function sendAction(request: A2uiActionRequest): Promise<A2uiActionResponse> {
  const response = await fetch('/api/action', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  });

  const body = (await response.json()) as A2uiActionResponse & { message?: string };
  // A 422 with a structured A2UI error is still useful to the caller.
  if (!response.ok && !body.error) {
    throw new Error(body.message ?? `HTTP ${response.status}`);
  }
  return body;
}
