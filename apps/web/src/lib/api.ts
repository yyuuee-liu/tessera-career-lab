import type {
  A2uiActionRequest,
  A2uiActionResponse,
  A2uiMessage,
  A2uiSurfaceRequest,
  A2uiSurfaceResponse,
  IntentRequest,
  IntentResponse,
  WorkspaceState,
} from '@tessera/protocol';

export interface DatasetMeta {
  datasetId: string;
  label: string;
  description: string;
  dataStatus: 'mock' | 'verified';
  roleCount: number;
  profileCount: number;
  sourceCount: number;
  note: string;
}

export interface SessionResponse {
  sessionId: string;
  mode: 'mock' | 'live';
  phase: number;
  protocolVersion: string;
  catalogId: string;
  surfaceId: string;
  role: { id: string; displayName: string };
  workspace: WorkspaceState;
  serverRevision: number;
  messages: A2uiMessage[];
  dataset: DatasetMeta;
  datasetCounts: { roles: number; profiles: number };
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
  if (!response.ok && !body.error) {
    throw new Error(body.message ?? `HTTP ${response.status}`);
  }
  return body;
}

export async function requestSurface(request: A2uiSurfaceRequest): Promise<A2uiSurfaceResponse> {
  const response = await fetch('/api/surface', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  });
  const body = (await response.json()) as A2uiSurfaceResponse & { message?: string };
  if (!response.ok) {
    throw new Error(body.message ?? `HTTP ${response.status}`);
  }
  return body;
}

export async function requestIntent(request: IntentRequest): Promise<IntentResponse> {
  const response = await fetch('/api/intent', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  });
  return json<IntentResponse>(response);
}
