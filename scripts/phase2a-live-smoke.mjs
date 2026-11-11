#!/usr/bin/env node
/**
 * Real DeepSeek smoke test. Requires a running server with DEEPSEEK_API_KEY.
 * Never prints or writes the key. Exit 2 if Live is not configured.
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:8787';
const root = process.cwd();

const health = await fetch(`${baseUrl}/api/health`).then((response) => response.json());
if (!health.liveConfigured) {
  await writeFile(
    path.join(root, 'evidence/phase2a-live.json'),
    JSON.stringify(
      {
        status: 'skipped',
        generatedAt: new Date().toISOString(),
        reason: 'liveConfigured=false: server has no DEEPSEEK_API_KEY.',
        liveConfigured: false,
        model: health.agent?.model,
      },
      null,
      2,
    ),
  );
  console.error('[phase2a-live] SKIPPED: liveConfigured=false.');
  console.error('[phase2a-live] Set DEEPSEEK_API_KEY in .env (server-side) and restart the server.');
  console.error('[phase2a-live] No Live claim is made by this run.');
  process.exit(2);
}

const session = await fetch(`${baseUrl}/api/session`).then((response) => response.json());
const workspace = {
  ...session.workspace,
  focusedRoleId: 'technical-artist',
  selectedRoleIds: ['technical-artist'],
  comparisonRoleIds: ['technical-artist', 'game-designer'],
  activeStage: 'explore',
};
const request = {
  sessionId: session.sessionId,
  mode: 'live',
  stage: 'explore',
  task: '我想了解技术美术这个职业，它主要做什么？',
  workspace,
  surfaceEpoch: 0,
};

const started = Date.now();
const response = await fetch(`${baseUrl}/api/agent/task`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(request),
}).then(async (res) => ({ status: res.status, body: await res.json() }));
const wallMs = Date.now() - started;

const evidence = {
  generatedAt: new Date().toISOString(),
  baseUrl,
  httpStatus: response.status,
  wallMs,
  health: {
    liveConfigured: health.liveConfigured,
    model: health.agent?.model,
    fallbackModel: health.agent?.fallbackModel,
  },
  request: {
    mode: request.mode,
    stage: request.stage,
    task: request.task,
    surfaceEpoch: request.surfaceEpoch,
  },
  response: {
    ok: response.body.ok,
    mode: response.body.mode,
    error: response.body.error ?? null,
    meta: response.body.meta ?? null,
    componentCount: Array.isArray(response.body.messages)
      ? response.body.messages.reduce(
          (count, message) => ('updateComponents' in message ? message.updateComponents.components.length : count),
          0,
        )
      : 0,
    messageTypes: Array.isArray(response.body.messages)
      ? response.body.messages.map((message) => Object.keys(message).find((key) => key !== 'version'))
      : [],
    draft: response.body.draft ?? null,
  },
};

await writeFile(path.join(root, 'evidence/phase2a-live.json'), JSON.stringify(evidence, null, 2));

if (!response.body.ok) {
  console.error(`[phase2a-live] FAILED: ${response.status} ${response.body.error?.code ?? 'unknown'} — ${response.body.error?.message ?? ''}`);
  process.exit(1);
}

console.log(
  JSON.stringify(
    {
      ok: true,
      httpStatus: response.status,
      wallMs,
      model: response.body.meta?.model,
      latencyMs: response.body.meta?.latencyMs,
      usage: response.body.meta?.usage,
      repaired: response.body.meta?.repaired,
      viewType: response.body.meta?.viewType,
      componentCount: evidence.response.componentCount,
      sourceIds: response.body.meta?.sourceIds,
    },
    null,
    2,
  ),
);
