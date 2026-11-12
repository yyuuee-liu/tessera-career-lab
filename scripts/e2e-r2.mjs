#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = process.cwd();
const appUrl = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const apiUrl = process.env.API_URL ?? 'http://127.0.0.1:8787';
const chromePath = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const dir = path.join(root, 'evidence/screenshots/r2');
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
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
  const file = path.join(dir, name);
  await page.screenshot({ path: file, fullPage: true });
  screenshots.push(path.relative(root, file));
  console.log(`✓ screenshot ${name}`);
}

await mkdir(dir, { recursive: true });
const profile = {
  schemaVersion: 1,
  currentStage: 'career-changer',
  education: { level: '本科', field: '视觉传达' },
  background: { currentRole: '品牌设计师', experienceAreas: ['品牌设计'], skills: ['Figma'] },
  goals: { directions: ['AI 产品经理'], targetRoleIds: [], uncertain: false },
  location: { cities: ['上海'], remote: false },
  preferences: { workStyle: '团队协作', contentFocus: '内容', learningInvestment: '中等', incomeImportance: '中等' },
  completeness: 'complete',
  updatedAt: new Date().toISOString(),
};
const workspace = {
  schemaVersion: 2,
  selectedRoleIds: ['technical-artist', 'game-designer'],
  comparisonRoleIds: ['technical-artist', 'game-designer'],
  comparisonDimensions: ['responsibilities', 'skills'],
  preferences: { region: '', workStyle: '', contentFocus: '', learningInvestment: '', incomeImportance: '', unknowns: [] },
  constraints: { mustHave: [], avoid: [] },
  savedFindings: [],
  preparationItems: [],
  interviewAttempts: [],
  activeTask: { module: 'explore', intent: 'explore', surfaceId: null, narrative: '了解技术美术，告诉我是否值得继续', updatedAt: new Date().toISOString() },
  activeStage: 'explore',
  focusedRoleId: 'technical-artist',
  targetRoleId: null,
  stageMeta: {
    explore: { builtFrom: null, lastVisitedAt: null },
    compare: { builtFrom: null, lastVisitedAt: null },
    decide: { builtFrom: null, lastVisitedAt: null },
    prepare: { builtFrom: null, lastVisitedAt: null },
  },
  updatedAt: new Date().toISOString(),
};

let browser;
let result;
try {
  const health = await fetch(`${apiUrl}/api/health`).then((response) => response.json());
  assert(Boolean(health.liveConfigured), 'Live is configured');

  browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  await context.addInitScript(({ p, w }) => {
    localStorage.setItem('tessera.career-lab.profile.v1', JSON.stringify(p));
    localStorage.setItem('tessera.career-lab.workspace.v1', JSON.stringify(w));
    localStorage.setItem('tessera.career-lab.mode.v1', 'live');
  }, { p: profile, w: workspace });
  const page = await context.newPage();
  let agentRequests = 0;
  page.on('request', (request) => {
    if (request.url().includes('/api/agent/task')) agentRequests += 1;
  });
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(`${appUrl}/workspace?stage=explore`, { waitUntil: 'networkidle' });
  await page.waitForFunction(
    () => document.querySelector('[data-testid="agent-meta"]')?.textContent?.includes('LIVE'),
    undefined,
    { timeout: 45_000 },
  );
  await page.waitForTimeout(500);
  assert((await page.locator('.tl-analysis-tabs').innerText()).includes('可视化分析'), 'visual analysis tab is present');
  const visualText = await page.locator('[data-testid="a2ui-surface"]').innerText();
  assert(visualText.length > 50, 'visual analysis rendered');
  const visualMeta = await page.locator('[data-testid="agent-meta"]').innerText();
  const componentMatch = visualMeta.match(/(\d+) 组件/);
  const budgetMatch = visualMeta.match(/预算 (\d+)/);
  const visualComponents = componentMatch ? Number(componentMatch[1]) : 0;
  const visualBudget = budgetMatch ? Number(budgetMatch[1]) : 0;
  assert(visualComponents > 0 && visualBudget > 0, 'visual analysis exposes component count and budget');
  await shot(page, '01-explore-visual.png');

  const callsBeforeToggle = agentRequests;
  await page.getByRole('tab', { name: 'AI 解读' }).click();
  await page.waitForTimeout(500);
  const narrativeText = await page.locator('[data-testid="analysis-narrative"]').innerText();
  assert(narrativeText.length > 50, 'AI narrative rendered');
  assert(agentRequests === callsBeforeToggle, 'switching to AI narrative makes zero additional model calls');
  assert(narrativeText.includes('技术美术') || narrativeText.includes('技术'), 'narrative keeps the same subject');
  await shot(page, '02-explore-narrative.png');

  await page.getByRole('tab', { name: '可视化分析' }).click();
  await page.waitForTimeout(300);
  const surfaceBeforeAnswer = await page.locator('[data-testid="a2ui-surface"]').count();

  // Short follow-up: direct answer, no full surface rebuild.
  await page.getByLabel('描述你的职业任务').fill('技术美术最需要补的一项技能是什么？用一句话回答。');
  await page.getByLabel('描述你的职业任务').press('Enter');
  await page.waitForTimeout(500);
  await page.locator('.tl-intent-preview').getByRole('button', { name: '开始' }).click();
  await page.waitForFunction(
    () => document.querySelector('.tl-answer-inline')?.textContent?.includes('直接回答'),
    undefined,
    { timeout: 45_000 },
  );
  await page.waitForTimeout(500);
  assert(await page.locator('.tl-answer-inline').isVisible(), 'short follow-up shows a direct answer');
  assert((await page.locator('.tl-answer-inline').innerText()).length > 30, 'direct answer contains a substantive response');
  assert((await page.locator('[data-testid="a2ui-surface"]').count()) === surfaceBeforeAnswer, 'short answer keeps the existing visual surface');
  assert(agentRequests > callsBeforeToggle, 'short answer uses its own model call');
  await shot(page, '03-short-answer.png');

  // Compare: a second complex task type, still using one result for both views.
  const callsBeforeCompare = agentRequests;
  await page.locator('.tl-stage-rail .tl-stage-step').filter({ hasText: '比较' }).first().click();
  await page.waitForTimeout(1000);
  await page.waitForFunction(
    () => document.querySelector('[data-testid="agent-meta"]')?.textContent?.includes('LIVE'),
    undefined,
    { timeout: 45_000 },
  );
  await page.waitForTimeout(600);
  const compareVisualText = await page.locator('[data-testid="a2ui-surface"]').innerText();
  assert(compareVisualText.includes('技术美术') && compareVisualText.includes('游戏策划'), 'compare visual includes both roles');
  assert(agentRequests > callsBeforeCompare, 'compare visual uses a Live call');
  await shot(page, '04-compare-visual.png');

  const callsBeforeCompareToggle = agentRequests;
  await page.getByRole('tab', { name: 'AI 解读' }).click();
  await page.waitForTimeout(400);
  const compareNarrativeText = await page.locator('[data-testid="analysis-narrative"]').innerText();
  assert(compareNarrativeText.includes('技术美术') && compareNarrativeText.includes('游戏策划'), 'compare narrative uses the same two roles');
  assert(agentRequests === callsBeforeCompareToggle, 'compare view switch makes zero additional model calls');
  await shot(page, '05-compare-narrative.png');

  assert(pageErrors.length === 0, 'no page errors', { pageErrors });
  assert(consoleErrors.length === 0, 'no console errors', { consoleErrors });

  result = {
    ok: true,
    generatedAt: new Date().toISOString(),
    assertions,
    screenshots,
    agentRequests,
    visual: { componentCount: visualComponents, budget: visualBudget, meta: visualMeta },
    compareMeta: await page.locator('[data-testid="agent-meta"]').innerText(),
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

await writeFile(path.join(root, 'evidence/r2-e2e.json'), JSON.stringify(result, null, 2));
if (!result.ok) {
  console.error('\nR2 E2E FAILED\n', result.error);
  process.exit(1);
}
console.log('\nR2 E2E PASSED');
console.log(JSON.stringify({ assertions: assertions.length, agentRequests: result.agentRequests, screenshots }, null, 2));
