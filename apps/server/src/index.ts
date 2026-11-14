import express from 'express';
import { z } from 'zod';
import {
  A2UI_WIRE_VERSION,
  TESSERA_CATALOG_ID,
  migrateWorkspace,
  stageFingerprint,
  type A2uiActionRequest,
  type A2uiSurfaceRequest,
  type StageId,
} from '@tessera/protocol';
import { DATASET_META, listProfiles, listRoles } from '@tessera/career-data';
import { userProfileSchema } from '@tessera/user-profile';
import {
  analysisFeedbackSchema,
  clarificationAnswerSchema,
  userUnderstandingSchema,
} from '@tessera/user-understanding';
import { executeAction } from './actions';
import { DEMO_ROLE } from './data';
import { createSession, getSession, listSessionCount } from './session';
import { buildInitialMessages, EXPLORE_SURFACE_ID } from './surfaces';
import { executePhase1Action } from './phase1/actions';
import { routeIntent } from './phase1/intent';
import { buildStageSurface, stageSurfaceId } from './phase1/surfaces';
import { getDeepSeekConfig, describeConfig } from './phase2/env';
import { runAgentTask } from './phase2/agent';
import { buildStubDraft } from './phase2/preview';
import { compileDraft } from './phase2/compiler';
import { getRecentAgentRuns } from './phase2/logger';
import { extractJd } from './jd/extract';
import { LLMError } from './phase2/deepseek';

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '127.0.0.1';

const stageSchema = z.enum(['explore', 'compare', 'decide', 'prepare']);

const actionRequestSchema = z.object({
  sessionId: z.string().min(1),
  surfaceId: z.string().min(1),
  name: z.string().min(1),
  sourceComponentId: z.string().min(1),
  context: z.record(z.unknown()).default({}),
  timestamp: z.string().min(1),
  workspace: z.unknown().optional(),
  actionId: z.string().optional(),
  baseRevision: z.number().optional(),
  surfaceEpoch: z.number().optional(),
});

const surfaceRequestSchema = z.object({
  sessionId: z.string().min(1),
  stage: stageSchema,
  surfaceEpoch: z.number().int().nonnegative(),
  fingerprint: z.string(),
  workspace: z.unknown(),
});

const intentRequestSchema = z.object({
  sessionId: z.string().optional(),
  text: z.string(),
  workspace: z.unknown().optional(),
});

const agentTaskSchema = z.object({
  sessionId: z.string().min(1),
  taskId: z.string().min(1).max(120).optional(),
  mode: z.enum(['mock', 'live']),
  stage: stageSchema,
  task: z.string().min(1).max(2000),
  workspace: z.unknown(),
  profile: z.unknown().optional(),
  understanding: z.unknown().optional(),
  clarifications: z.array(clarificationAnswerSchema).max(4).optional(),
  feedback: z.array(analysisFeedbackSchema).max(5).optional(),
  surfaceEpoch: z.number().int().nonnegative(),
  recentActions: z
    .array(
      z.object({
        name: z.string(),
        at: z.string(),
        context: z.record(z.unknown()).default({}),
      }),
    )
    .optional(),
});

const jdExtractSchema = z.object({
  text: z.string().min(30).max(20000),
  mode: z.enum(['mock', 'live']),
  sourceLabel: z.string().max(120).optional(),
  sourceUrl: z.string().max(500).optional(),
});

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

app.use((req, _res, next) => {
  console.log(`[http] ${req.method} ${req.path}`);
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mode: 'mock',
    phase: 1,
    protocolVersion: A2UI_WIRE_VERSION,
    catalogId: TESSERA_CATALOG_ID,
    sessions: listSessionCount(),
    dataset: DATASET_META,
    liveConfigured: getDeepSeekConfig().configured,
    agent: describeConfig(),
  });
});

app.get('/api/session', (req, res) => {
  const requested = typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined;
  const session = requested ? getSession(requested) : undefined;
  const active = session ?? createSession();

  // Legacy Phase 0 surface, kept only for /phase0 regression. The Phase 1
  // product requests stage surfaces explicitly.
  const messages = buildInitialMessages(active.workspace, active.surfaceId);
  console.log(
    `[a2ui] session=${active.id} resumed=${Boolean(session)} legacySurface=${active.surfaceId} messages=${messages.length}`,
  );

  res.json({
    sessionId: active.id,
    mode: 'mock',
    phase: 1,
    protocolVersion: A2UI_WIRE_VERSION,
    catalogId: TESSERA_CATALOG_ID,
    surfaceId: active.surfaceId,
    role: {
      id: DEMO_ROLE.id,
      displayName: DEMO_ROLE.displayName,
    },
    workspace: active.workspace,
    serverRevision: active.serverRevision,
    messages,
    dataset: DATASET_META,
    datasetCounts: {
      roles: listRoles().length,
      profiles: listProfiles().length,
    },
    liveConfigured: getDeepSeekConfig().configured,
    agent: describeConfig(),
    serverTime: new Date().toISOString(),
  });
});

app.post('/api/intent', (req, res) => {
  const parsed = intentRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, code: 'INVALID_INTENT_ENVELOPE', issues: parsed.error.issues });
    return;
  }

  const active = parsed.data.sessionId ? getSession(parsed.data.sessionId) : undefined;
  const workspace = parsed.data.workspace
    ? migrateWorkspace(parsed.data.workspace)
    : active?.workspace;

  if (!workspace) {
    res.status(400).json({ ok: false, code: 'MISSING_WORKSPACE' });
    return;
  }

  const intent = routeIntent(parsed.data.text, workspace);
  console.log(`[intent] stage=${intent.stage} kind=${intent.kind} roles=${(intent.roleIds ?? []).join(',')}`);
  res.json({ ok: true, intent });
});

app.post('/api/surface', (req, res) => {
  const parsed = surfaceRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, code: 'INVALID_SURFACE_ENVELOPE', issues: parsed.error.issues });
    return;
  }

  const session = getSession(parsed.data.sessionId);
  if (!session) {
    res.status(404).json({ ok: false, code: 'SESSION_NOT_FOUND' });
    return;
  }

  const request = parsed.data as A2uiSurfaceRequest;
  const workspace = migrateWorkspace(request.workspace);
  session.workspace = workspace;

  const stage = request.stage as StageId;
  const fingerprint = stageFingerprint(workspace, stage);
  const surfaceId = stageSurfaceId(stage, fingerprint);
  const messages = buildStageSurface(stage, workspace, surfaceId);

  console.log(
    `[surface] stage=${stage} surface=${surfaceId} epoch=${request.surfaceEpoch} messages=${messages.length}`,
  );

  res.json({
    ok: true,
    sessionId: session.id,
    stage,
    surfaceId,
    surfaceEpoch: request.surfaceEpoch,
    fingerprint,
    messages,
    mode: 'mock',
    serverRevision: session.serverRevision,
  });
});

app.post('/api/agent/task', async (req, res) => {
  const parsed = agentTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_AGENT_ENVELOPE',
      message: 'The agent task envelope does not match the protocol contract.',
      issues: parsed.error.issues,
    });
    return;
  }

  const session = getSession(parsed.data.sessionId);
  if (!session) {
    res.status(404).json({ ok: false, code: 'SESSION_NOT_FOUND' });
    return;
  }

  const workspace = migrateWorkspace(parsed.data.workspace);
  session.workspace = workspace;
  let profile;
  if (parsed.data.profile !== undefined) {
    const parsedProfile = userProfileSchema.safeParse(parsed.data.profile);
    if (!parsedProfile.success) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PROFILE',
        message: 'The profile envelope is malformed.',
        issues: parsedProfile.error.issues,
      });
      return;
    }
    profile = parsedProfile.data;
  }
  let understanding;
  if (parsed.data.understanding !== undefined) {
    const parsedUnderstanding = userUnderstandingSchema.safeParse(parsed.data.understanding);
    if (!parsedUnderstanding.success) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_UNDERSTANDING',
        message: 'The understanding envelope is malformed.',
        issues: parsedUnderstanding.error.issues,
      });
      return;
    }
    understanding = parsedUnderstanding.data;
  }
  const request = {
    ...parsed.data,
    stage: parsed.data.stage as StageId,
    workspace,
    profile,
    understanding,
    clarifications: parsed.data.clarifications,
    feedback: parsed.data.feedback,
  };

  console.log(
    `[agent] task inbound session=${session.id} mode=${request.mode} stage=${request.stage} task=${request.task.slice(0, 120)}`,
  );

  const response = await runAgentTask(request, {
    recentActions: session.recentActions,
  });

  const status = response.ok
    ? 200
    : response.error?.code === 'LIVE_NOT_CONFIGURED'
      ? 503
      : response.error?.code === 'LLM_TIMEOUT'
        ? 504
        : response.error?.code === 'LLM_NETWORK_ERROR' || response.error?.code === 'LLM_HTTP_ERROR'
          ? 502
          : 422;

  console.log(
    `[agent] task result status=${response.ok ? 'ok' : 'error'} mode=${response.mode} surface=${response.surfaceId} error=${response.error?.code ?? 'none'} latency=${response.meta.latencyMs}ms`,
  );
  res.status(status).json(response);
});

app.post('/api/jd/extract', async (req, res) => {
  const parsed = jdExtractSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      mode: 'mock',
      extraction: null,
      meta: null,
      error: { code: 'INVALID_JD_ENVELOPE', message: 'JD 文本或模式不符合要求。', retryable: false },
    });
    return;
  }
  const started = Date.now();
  console.log(`[jd] extract inbound mode=${parsed.data.mode} chars=${parsed.data.text.length}`);
  try {
    const result = await extractJd(parsed.data);
    console.log(`[jd] extract result ok mode=${result.mode} model=${result.meta.model} latency=${result.meta.latencyMs}ms`);
    res.status(200).json(result);
  } catch (error) {
    const known = error instanceof LLMError;
    const code = known ? error.code : 'INTERNAL_ERROR';
    const status = code === 'LIVE_NOT_CONFIGURED' ? 503 : code === 'LLM_TIMEOUT' ? 504 : 422;
    console.log(`[jd] extract result error=${code} latency=${Date.now() - started}ms`);
    res.status(status).json({
      ok: false,
      mode: parsed.data.mode,
      extraction: null,
      meta: null,
      error: {
        code,
        message: error instanceof Error ? error.message : 'JD 抽取失败。',
        retryable: known ? error.retryable : false,
      },
    });
  }
});

app.get('/api/agent/preview', (_req, res) => {
  if (process.env.NODE_ENV === 'production') {
    res.status(404).json({ ok: false, code: 'NOT_FOUND' });
    return;
  }
  try {
    const draft = buildStubDraft();
    const messages = compileDraft(draft, 'phase2a-stub-surface');
    res.json({
      ok: true,
      mode: 'stub',
      note: 'Stub SurfaceDraft compiled through the production validator/compiler; not a Live model call.',
      draft: {
        viewType: draft.viewType,
        title: draft.title,
        componentCount: draft.components.length,
        sourceIds: draft.sourceIds,
      },
      messages,
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      code: 'PREVIEW_FAILED',
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

app.get('/api/agent/runs', (_req, res) => {
  res.json({ runs: getRecentAgentRuns() });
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

  // Legacy Phase 0 actions have no actionId and expect UI messages back.
  const response = request.actionId
    ? executePhase1Action(session, request)
    : executeAction(session, request);

  console.log(
    `[a2ui] action result ok=${response.ok} dedup=${response.deduplicated ?? false} messages=${response.messages.length} error=${response.error?.code ?? 'none'}`,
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
  console.log(`[server] Tessera Phase 1 mock agent on http://${HOST}:${PORT}`);
  console.log(`[server] legacySurface=${EXPLORE_SURFACE_ID} protocol=${A2UI_WIRE_VERSION}`);
  console.log(`[server] dataset roles=${listRoles().length} profiles=${listProfiles().length}`);
});
