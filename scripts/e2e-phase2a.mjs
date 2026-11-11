#!/usr/bin/env node
/**
 * Phase 2A acceptance: stub SurfaceDraft render, Mock/Live states, no-key
 * handling, agent run logs, and no secret leakage in the browser surface.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = process.cwd();
const appUrl = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const apiUrl = process.env.API_URL ?? 'http://127.0.0.1:8787';
const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const screenshotDir = path.join(root, 'evidence/screenshots/phase2a');
const screenshots = [];
const assertions = [];
const consoleErrors = [];
const pageErrors = [];

function assert(condition, message, detail = undefined) {
  if (!condition) throw new Error(`Assertion failed: ${message}${detail ? ` — ${JSON.stringify(detail)}` : ''}`);
  assertions.push({ message, at: new Date().toISOString() });
  console.log(`✓ ${message}`);
}

async function shot(page, name) {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelector('.tl-toast button')?.click();
  });
  await page.waitForTimeout(250);
  const file = path.join(screenshotDir, name);
  await page.screenshot({ path: file, fullPage: true });
  screenshots.push(path.relative(root, file));
  console.log(`✓ screenshot ${name}`);
}

await mkdir(screenshotDir, { recursive: true });
let browser;
let result;

try {
  const health = await fetch(`${apiUrl}/api/health`).then((response) => response.json());
  const liveConfigured = Boolean(health.liveConfigured);
  console.log(`· liveConfigured=${liveConfigured}`);

  browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  // Stub SurfaceDraft -> same compiler/validator -> official renderer.
  await page.goto(`${appUrl}/agent-preview.html`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="phase2a-preview-surface"]', { timeout: 10_000 });
  await page.waitForTimeout(500);
  const preview = await page.evaluate(() => window.__PHASE2A_PREVIEW__);
  assert(Boolean(preview?.ok), 'stub SurfaceDraft passed validation and rendered');
  assert(preview?.draft?.viewType === 'profile', 'preview draft keeps its declared viewType');
  const previewText = await page.locator('[data-testid="phase2a-preview-surface"]').innerText();
  assert(previewText.includes('技术美术'), 'preview renders the role title');
  assert(previewText.includes('进入比较'), 'preview renders an A2UI action button');
  assert((await page.locator('.evidence-chip').count()) === 1, 'preview renders the custom EvidenceChip');
  await shot(page, '01-stub-surfacedraft-render.png');

  // App default Mock.
  await page.goto(`${appUrl}/workspace?stage=explore`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /技术美术/ }).first().click();
  await page.waitForTimeout(1200);
  assert((await page.locator('[data-testid="agent-meta"]').innerText()).includes('MOCK'), 'Mock mode is explicit in the UI');
  const mockSurfaceText = await page.locator('[data-testid="a2ui-surface"]').innerText();
  assert(mockSurfaceText.includes('技术美术'), 'Mock A2UI surface renders');
  await shot(page, '02-mock-default.png');

  // Switch to Live.
  await page.locator('.tl-mode-switch').getByRole('button', { name: 'Live' }).click();
  if (liveConfigured) {
    await page.waitForFunction(
      () => document.querySelector('[data-testid="agent-meta"]')?.textContent?.includes('LIVE'),
      undefined,
      { timeout: 35_000 },
    );
    const liveMeta = await page.locator('[data-testid="agent-meta"]').innerText();
    assert(liveMeta.includes('LIVE'), 'Live mode reports LIVE metadata');
    assert(liveMeta.includes('tokens'), 'Live metadata includes token usage');
    assert(liveMeta.includes('ms'), 'Live metadata includes latency');
    const liveSurface = await page.locator('[data-testid="a2ui-surface"]').innerText();
    assert(liveSurface.length > 20, 'Live A2UI surface rendered');
    assert(!(await page.locator('.tl-agent-error').count()), 'Live success has no error banner');
    await shot(page, '03-live-surface.png');
  } else {
    await page.waitForSelector('.tl-agent-error', { timeout: 10_000 });
    const errorText = await page.locator('.tl-agent-error').innerText();
    assert(errorText.includes('Live 未配置') || errorText.includes('DEEPSEEK_API_KEY'), 'Live without key shows explicit configuration error');
    const lastGood = await page.locator('[data-testid="a2ui-surface"]').innerText();
    assert(lastGood.includes('技术美术'), 'Live failure keeps last-good Mock surface');
    assert((await page.locator('[data-testid="agent-meta"]').innerText()).includes('MOCK'), 'last-good surface still reports MOCK metadata');
    await shot(page, '03-live-not-configured.png');

    await page.locator('.tl-mode-switch').getByRole('button', { name: 'Mock' }).click();
    await page.waitForTimeout(1200);
    assert((await page.locator('.tl-agent-error').count()) === 0, 'switching back to Mock clears Live error');
    assert((await page.locator('[data-testid="agent-meta"]').innerText()).includes('MOCK'), 'Mock mode restored explicitly');
    await shot(page, '04-mock-restored.png');
  }

  // Structured logs and direct endpoint status.
  const runs = await fetch(`${apiUrl}/api/agent/runs`).then((response) => response.json());
  assert(Array.isArray(runs.runs) && runs.runs.length > 0, 'agent run log is present');
  const serializedRuns = JSON.stringify(runs);
  assert(!serializedRuns.includes('DEEPSEEK_API_KEY'), 'agent run log does not include env key names/values');
  assert(!serializedRuns.includes('test-key'), 'agent run log does not include test secrets');

  const session = await fetch(`${apiUrl}/api/session`).then((response) => response.json());
  const direct = await fetch(`${apiUrl}/api/agent/task`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      sessionId: session.sessionId,
      mode: 'live',
      stage: 'explore',
      task: '了解技术美术',
      workspace: {
        ...session.workspace,
        focusedRoleId: 'technical-artist',
        selectedRoleIds: ['technical-artist'],
      },
      surfaceEpoch: 0,
    }),
  }).then(async (response) => ({ status: response.status, body: await response.json() }));

  if (liveConfigured) {
    assert(direct.status === 200 && direct.body.ok, 'direct Live endpoint returns a validated surface');
    assert(direct.body.meta?.usage?.totalTokens > 0, 'direct Live response includes token usage');
    assert((direct.body.messages?.length ?? 0) === 3, 'direct Live response has create/update/data messages');
  } else {
    assert(direct.status === 503, 'direct Live endpoint returns 503 when unconfigured');
    assert(direct.body.error?.code === 'LIVE_NOT_CONFIGURED', 'direct Live error is LIVE_NOT_CONFIGURED');
  }

  // The browser page must not contain a server key.
  const pageText = await page.locator('body').innerText();
  assert(!pageText.includes('DEEPSEEK_API_KEY='), 'browser page does not contain a key assignment');

  const expectedConsoleError = liveConfigured
    ? []
    : consoleErrors.filter((line) => !/Failed to load resource.*503|status of 503/.test(line));
  const unexpectedConsoleErrors = expectedConsoleError.filter(
    (line) => !/Failed to load resource.*(503|502|504)/.test(line),
  );
  assert(pageErrors.length === 0, 'no page errors', { pageErrors });
  assert(unexpectedConsoleErrors.length === 0, 'no unexpected console errors', {
    unexpectedConsoleErrors,
  });

  result = {
    ok: true,
    generatedAt: new Date().toISOString(),
    liveConfigured,
    health: {
      liveConfigured: health.liveConfigured,
      model: health.agent?.model,
      fallbackModel: health.agent?.fallbackModel,
    },
    assertions,
    screenshots,
    preview,
    directAgentStatus: direct.status,
    directAgentError: direct.body.error ?? null,
    directAgentMeta: direct.body.meta ?? null,
    runLogs: runs.runs,
    consoleErrors,
    pageErrors,
  };
} catch (error) {
  result = {
    ok: false,
    generatedAt: new Date().toISOString(),
    error: error instanceof Error ? `${error.message}\n${error.stack}` : String(error),
    assertions,
    screenshots,
    consoleErrors,
    pageErrors,
  };
} finally {
  if (browser) await browser.close();
}

await writeFile(path.join(root, 'evidence/phase2a-e2e.json'), JSON.stringify(result, null, 2));

if (!result.ok) {
  console.error('\nPHASE 2A E2E FAILED\n', result.error);
  process.exit(1);
}

console.log('\nPHASE 2A E2E PASSED');
console.log(JSON.stringify({ assertions: assertions.length, liveConfigured: result.liveConfigured, screenshots }, null, 2));
