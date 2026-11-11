import express from 'express';
import { z } from 'zod';
import {
  A2UI_WIRE_VERSION,
  TESSERA_CATALOG_ID,
  type A2uiActionRequest,
} from '@tessera/protocol';
import { executeAction } from './actions';
import { DEMO_ROLE } from './data';
import { createSession, getSession, listSessionCount } from './session';
import { buildInitialMessages, EXPLORE_SURFACE_ID } from './surfaces';

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '127.0.0.1';

const actionRequestSchema = z.object({
  sessionId: z.string().min(1),
  surfaceId: z.string().min(1),
  name: z.string().min(1),
  sourceComponentId: z.string().min(1),
  context: z.record(z.unknown()).default({}),
  timestamp: z.string().min(1),
  workspace: z.unknown().optional(),
});

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

app.use((req, _res, next) => {
  console.log(`[http] ${req.method} ${req.path}`);
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mode: 'mock',
    protocolVersion: A2UI_WIRE_VERSION,
    catalogId: TESSERA_CATALOG_ID,
    sessions: listSessionCount(),
  });
});

app.get('/api/session', (req, res) => {
  const requested = typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined;
  const session = requested ? getSession(requested) : undefined;
  const active = session ?? createSession();

  const messages = buildInitialMessages(active.workspace, active.surfaceId);
  console.log(
    `[a2ui] session=${active.id} resumed=${Boolean(session)} surface=${active.surfaceId} messages=${messages.length}`,
  );
  for (const message of messages) {
    console.log(`[a2ui] outbound ${JSON.stringify(message)}`);
  }

  res.json({
    sessionId: active.id,
    mode: 'mock',
    protocolVersion: A2UI_WIRE_VERSION,
    catalogId: TESSERA_CATALOG_ID,
    surfaceId: active.surfaceId,
    role: {
      id: DEMO_ROLE.id,
      displayName: DEMO_ROLE.displayName,
    },
    workspace: active.workspace,
    messages,
    serverTime: new Date().toISOString(),
  });
});

app.post('/api/action', (req, res) => {
  const parsed = actionRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_ACTION_ENVELOPE',
      message: 'The action envelope does not match the protocol contract.',
      issues: parsed.error.issues,
    });
    return;
  }

  const session = getSession(parsed.data.sessionId);
  if (!session) {
    res.status(404).json({
      ok: false,
      code: 'SESSION_NOT_FOUND',
      message: 'The session is unknown or expired. Reload to create a new session.',
    });
    return;
  }
  const request = parsed.data as A2uiActionRequest;

  console.log(`[a2ui] action inbound ${JSON.stringify(request)}`);
  const response = executeAction(session, request);
  console.log(
    `[a2ui] action result ok=${response.ok} messages=${response.messages.length} error=${response.error?.code ?? 'none'}`,
  );
  for (const message of response.messages) {
    console.log(`[a2ui] outbound ${JSON.stringify(message)}`);
  }

  res.status(response.ok ? 200 : 422).json(response);
});

app.use((_req, res) => {
  res.status(404).json({ ok: false, code: 'NOT_FOUND' });
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[server] unhandled error', error);
  res.status(500).json({
    ok: false,
    code: 'INTERNAL_ERROR',
    message: error instanceof Error ? error.message : 'Unknown server error',
  });
});

app.listen(PORT, HOST, () => {
  console.log(`[server] Tessera Phase 0 mock agent on http://${HOST}:${PORT}`);
  console.log(`[server] surface=${EXPLORE_SURFACE_ID} protocol=${A2UI_WIRE_VERSION}`);
});
