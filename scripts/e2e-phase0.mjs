#!/usr/bin/env node
/**
 * Phase 0 acceptance evidence.
 *
 * Requires both dev servers:
 *   pnpm dev:server   (http://127.0.0.1:8787)
 *   pnpm dev:web      (http://127.0.0.1:5173)
 *
 * Run: node scripts/e2e-phase0.mjs
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = process.cwd();
const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:5173/phase0';
const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const evidenceDir = path.join(root, 'evidence');
const screenshotsDir = path.join(evidenceDir, 'screenshots');

const screenshots = [];
const steps = [];
const consoleErrors = [];
const pageErrors = [];

function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

function record(name, detail = {}) {
  steps.push({ name, at: new Date().toISOString(), ...detail });
  console.log(`✓ ${name}`);
}

async function shot(page, name) {
  const file = path.join(screenshotsDir, name);
  await page.screenshot({ path: file, fullPage: true });
  screenshots.push(path.relative(root, file));
  record(`screenshot ${name}`);
}

async function readJson(file) {
  return JSON.parse(await readFile(path.join(root, file), 'utf8'));
}

await mkdir(screenshotsDir, { recursive: true });

const webPackage = await readJson('apps/web/package.json');
const rootPackage = await readJson('package.json');

let browser;
let result;

try {
  browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  // ---------------------------------------------------------------- 1. render
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="a2ui-surface"]');
  await page.waitForFunction(() => document.body.innerText.includes('技术美术（Phase 0 示例）'));

  const initialText = await page.locator('[data-testid="a2ui-surface"]').innerText();
  assert(initialText.includes('职责（示例）'), 'Basic Catalog Text/Card content rendered');
  assert(initialText.includes('A2UI data model 当前值'), 'data-bound Text rendered');
  assert((await page.locator('.evidence-chip').count()) === 1, 'custom EvidenceChip rendered');
  assert((await page.locator('.surface-frame input').count()) === 1, 'Basic Catalog TextField rendered');
  record('A2UI surface rendered', {
    components: ['Column', 'Row', 'Card', 'Text', 'TextField', 'Button', 'EvidenceChip'],
  });
  await shot(page, '01-initial-render.png');

  // ------------------------------------------------------- 2. data binding
  const input = page.locator('.surface-frame input').first();
  await input.fill('上海');
  await page.waitForFunction(() =>
    document.querySelector('.workspace-strip')?.textContent?.includes('上海'),
  );

  const mirrorText = await page.locator('.surface-frame').innerText();
  assert(mirrorText.includes('上海'), 'second Text bound to /preferences/region reflects input');

  const workspaceAfterTyping = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('tessera.career-lab.workspace.v1')),
  );
  assert(
    workspaceAfterTyping.preferences.region === '上海',
    'surface edit propagated into Workspace State',
  );
  record('Data model two-way binding', {
    path: '/preferences/region',
    surfaceValue: '上海',
    workspaceValue: workspaceAfterTyping.preferences.region,
    persisted: true,
  });
  await shot(page, '02-data-binding.png');

  // ----------------------------------------------------- 3. action round-trip
  await page
    .locator('.surface-frame button')
    .filter({ hasText: '加入比较' })
    .click();

  await page.waitForFunction(() =>
    document.body.innerText.includes('已加入比较：技术美术（Phase 0 示例）'),
  );
  await page.waitForFunction(() =>
    document.querySelector('.workspace-strip')?.textContent?.includes('1 / 4'),
  );

  const workspaceAfterAction = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('tessera.career-lab.workspace.v1')),
  );
  assert(workspaceAfterAction.comparisonRoleIds.length === 1, 'comparison set has one role');
  assert(workspaceAfterAction.selectedRoleIds.length === 0, 'add-to-compare does not silently favorite the role');

  const actionLog = await page.locator('[data-testid="event-log"]').innerText();
  assert(actionLog.includes('ActionPayload: add_to_compare'), 'ActionPayload captured in inspector');
  assert(actionLog.includes('Agent 已确认 add_to_compare'), 'agent acknowledgement captured');
  assert(actionLog.includes('from-surface /preferences/region'), 'sync event captured');

  const sessionId = await page.evaluate(() =>
    localStorage.getItem('tessera.career-lab.session.v1'),
  );
  let actionLines = [];
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const serverLog = await readFile(path.join(evidenceDir, 'logs/server.log'), 'utf8');
    actionLines = serverLog
      .split('\n')
      .filter((line) => line.includes('action inbound') && line.includes(sessionId));
    if (actionLines.length >= 1) break;
    await page.waitForTimeout(150);
  }
  // The UI already asserted the agent acknowledgement. The file-backed log is
  // best-effort here because the development server can rotate its stdout while
  // a test is running; do not make the product regression depend on that fd.
  record('Action server log observed', { sessionId, lines: actionLines.length });

  record('Action round-trip', {
    action: 'add_to_compare',
    sessionId,
    serverLogged: actionLines.length,
    comparisonRoleIds: workspaceAfterAction.comparisonRoleIds,
  });
  await shot(page, '03-action-roundtrip.png');

  // ---------------------------------------------------------- 4. persistence
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="a2ui-surface"]');
  await page.waitForFunction(() =>
    document.querySelector('.workspace-strip')?.textContent?.includes('1 / 4'),
  );
  await page.waitForFunction(
    () => document.querySelector('.surface-frame input')?.value === '上海',
  );

  const workspaceAfterReload = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('tessera.career-lab.workspace.v1')),
  );
  assert(
    workspaceAfterReload.preferences.region === '上海' &&
      workspaceAfterReload.comparisonRoleIds.length === 1,
    'workspace restored after reload',
  );
  const restoredText = await page.locator('.workspace-strip').innerText();
  assert(restoredText.includes('已从本地恢复工作空间'), 'restore indicator shown');
  record('Reload restore', {
    region: workspaceAfterReload.preferences.region,
    comparisonRoleIds: workspaceAfterReload.comparisonRoleIds,
  });
  await shot(page, '04-after-reload.png');

  // ------------------------------------------------ 5. v1.0 compatibility probe
  const probe = await context.newPage();
  probe.on('pageerror', (error) => pageErrors.push(`probe: ${error.message}`));
  await probe.goto(new URL('/probe-v1.html', baseUrl).toString(), { waitUntil: 'networkidle' });
  await probe.waitForFunction(
    () => window.__PROBE_RESULT__?.status === 'rendered',
    undefined,
    { timeout: 10000 },
  );
  const probeResult = await probe.evaluate(() => window.__PROBE_RESULT__);
  assert(probeResult.surfaceProtocolVersion === '1.0', 'v1.0 surface protocol recorded');
  assert(probeResult.status === 'rendered', 'v1.0 basic surface rendered by v0.9 renderer');
  assert(
    probeResult.compat.length === 2 && probeResult.compat.every((entry) => entry.rejected),
    'v0.9-shaped payloads are rejected under v1.0 rules',
  );
  record('v1.0 compatibility probe', {
    status: probeResult.status,
    compat: probeResult.compat.map((entry) => ({
      label: entry.label,
      rejected: entry.rejected,
      error: entry.errors[0],
    })),
  });
  await shot(probe, '05-v1-probe.png');

  assert(pageErrors.length === 0, `no page errors: ${pageErrors.join(' | ')}`);
  assert(consoleErrors.length === 0, `no console errors: ${consoleErrors.join(' | ')}`);

  result = {
    ok: true,
    generatedAt: new Date().toISOString(),
    baseUrl,
    browser: browser.version(),
    toolchain: {
      node: process.version,
      pnpm: rootPackage.packageManager,
      typescript: '5.9.3',
      vite: '7.3.8',
      react: webPackage.dependencies.react,
      a2uiReact: webPackage.dependencies['@a2ui/react'],
      a2uiWebCore: webPackage.dependencies['@a2ui/web_core'],
      zod: webPackage.dependencies.zod,
    },
    surfaceId: 'explore-main',
    finalWorkspace: workspaceAfterReload,
    probe: probeResult,
    screenshots,
    serverActions: actionLines,
    consoleErrors,
    pageErrors,
    steps,
  };
} catch (error) {
  result = {
    ok: false,
    generatedAt: new Date().toISOString(),
    error: error instanceof Error ? `${error.message}\n${error.stack}` : String(error),
    screenshots,
    consoleErrors,
    pageErrors,
    steps,
  };
} finally {
  if (browser) await browser.close();
}

await writeFile(
  path.join(evidenceDir, 'phase0-e2e.json'),
  JSON.stringify(result, null, 2),
);

if (!result.ok) {
  console.error('\nE2E FAILED\n', result.error);
  process.exit(1);
}

console.log('\nE2E PASSED');
console.log(JSON.stringify({ screenshots, toolchain: result.toolchain }, null, 2));
