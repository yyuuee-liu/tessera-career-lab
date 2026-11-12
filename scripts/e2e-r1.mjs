#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = process.cwd();
const appUrl = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const apiUrl = process.env.API_URL ?? 'http://127.0.0.1:8787';
const chromePath = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const dir = path.join(root, 'evidence/screenshots/r1');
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

async function local(page, key) {
  return page.evaluate((storageKey) => JSON.parse(localStorage.getItem(storageKey) || 'null'), key);
}

await mkdir(dir, { recursive: true });
let browser;
let result;

try {
  const health = await fetch(`${apiUrl}/api/health`).then((response) => response.json());
  const liveConfigured = Boolean(health.liveConfigured);

  browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });

  // ------------------------------------------------------------ clarify flow
  const clarifyContext = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const clarifyPage = await clarifyContext.newPage();
  clarifyPage.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  clarifyPage.on('pageerror', (error) => pageErrors.push(error.message));

  await clarifyPage.goto(`${appUrl}/`, { waitUntil: 'networkidle' });
  await clarifyPage.waitForTimeout(600);
  const initialProfile = await local(clarifyPage, 'tessera.career-lab.profile.v1');
  assert(!initialProfile || initialProfile.completeness === 'empty', 'first-time user has no profile');
  await clarifyPage.getByLabel('描述你的职业任务').fill('了解技术美术，不确定是否适合转行');
  await clarifyPage.getByLabel('描述你的职业任务').press('Enter');
  await clarifyPage.waitForTimeout(500);
  await clarifyPage.locator('.tl-intent-preview').getByRole('button', { name: '开始' }).click();
  await clarifyPage.waitForTimeout(900);
  assert(await clarifyPage.locator('[data-testid="clarify-card"]').isVisible(), 'key uncertainty triggers a clarification card');
  const clarifyText = await clarifyPage.locator('[data-testid="clarify-card"]').innerText();
  assert(clarifyText.includes('你这次更想探索哪个方向'), 'clarify card asks goal direction');
  assert(clarifyText.includes('做取舍时，你最看重哪些因素'), 'clarify card asks decision priority');
  assert((clarifyText.match(/影响：/g) ?? []).length >= 2, 'each question explains its impact');
  await shot(clarifyPage, '01-clarify-gate.png');

  await clarifyPage.locator('[data-testid="clarify-card"]').getByRole('button', { name: '转向 AI 产品经理' }).click();
  await clarifyPage.locator('[data-testid="clarify-card"]').getByRole('button', { name: '工作内容' }).click();
  await clarifyPage.locator('[data-testid="clarify-card"]').getByRole('button', { name: '带着这些信息分析' }).click();
  await clarifyPage.waitForTimeout(1200);
  assert(await clarifyPage.locator('[data-testid="a2ui-surface"]').isVisible(), 'analysis continues after answering clarification');
  await clarifyPage.locator('.tl-agent-composer').getByRole('button', { name: '上下文与生成依据' }).click();
  await clarifyPage.waitForTimeout(350);
  const clarifiedContext = await clarifyPage.locator('.tl-context-drawer').innerText();
  assert(clarifiedContext.includes('本轮澄清'), 'task context records clarifications');
  assert(clarifiedContext.includes('转向 AI 产品经理'), 'task context shows human-readable answer');
  await shot(clarifyPage, '02-clarify-context.png');
  await clarifyPage.getByRole('button', { name: '关闭上下文' }).click();

  await clarifyPage.reload({ waitUntil: 'networkidle' });
  await clarifyPage.waitForTimeout(800);
  assert((await clarifyPage.locator('[data-testid="clarify-card"]').count()) === 0, 'clarification is not repeated after refresh');
  await clarifyPage.locator('.tl-agent-composer').getByRole('button', { name: '上下文与生成依据' }).click();
  await clarifyPage.waitForTimeout(300);
  assert((await clarifyPage.locator('.tl-context-drawer').innerText()).includes('转向 AI 产品经理'), 'clarification answers survive refresh');
  await clarifyPage.getByRole('button', { name: '关闭上下文' }).click();

  // New task, skip clarification, then a clear task must not ask.
  await clarifyPage.getByRole('button', { name: /工作台摘要/ }).click();
  await clarifyPage.waitForTimeout(250);
  await clarifyPage.getByRole('button', { name: /新任务（保留职业/ }).click();
  await clarifyPage.waitForTimeout(500);
  await clarifyPage.getByLabel('描述你的职业任务').fill('了解技术美术，不确定是否适合转行');
  await clarifyPage.getByLabel('描述你的职业任务').press('Enter');
  await clarifyPage.waitForTimeout(400);
  await clarifyPage.locator('.tl-intent-preview').getByRole('button', { name: '开始' }).click();
  await clarifyPage.waitForTimeout(800);
  assert(await clarifyPage.locator('[data-testid="clarify-card"]').isVisible(), 'new task can clarify once');
  await clarifyPage.getByRole('button', { name: '先按现有信息分析' }).click();
  await clarifyPage.waitForTimeout(1000);
  assert(await clarifyPage.locator('[data-testid="a2ui-surface"]').isVisible(), 'skip still produces analysis');
  await clarifyPage.locator('.tl-agent-composer').getByRole('button', { name: '上下文与生成依据' }).click();
  await clarifyPage.waitForTimeout(300);
  assert((await clarifyPage.locator('.tl-context-drawer').innerText()).includes('先按现有信息分析'), 'skipped clarification is recorded as an assumption');
  await shot(clarifyPage, '03-clarify-skipped.png');
  await clarifyPage.getByRole('button', { name: '关闭上下文' }).click();

  await clarifyPage.getByRole('button', { name: /工作台摘要/ }).click();
  await clarifyPage.waitForTimeout(250);
  await clarifyPage.getByRole('button', { name: /新任务（保留职业/ }).click();
  await clarifyPage.waitForTimeout(400);
  await clarifyPage.getByLabel('描述你的职业任务').fill('了解技术美术');
  await clarifyPage.getByLabel('描述你的职业任务').press('Enter');
  await clarifyPage.waitForTimeout(400);
  await clarifyPage.locator('.tl-intent-preview').getByRole('button', { name: '开始' }).click();
  await clarifyPage.waitForTimeout(900);
  assert((await clarifyPage.locator('[data-testid="clarify-card"]').count()) === 0, 'clear task goes straight to analysis');

  // -------------------------------------------------- understanding + Live
  const profile = {
    schemaVersion: 1,
    currentStage: 'career-changer',
    education: { level: '本科', field: '视觉传达' },
    background: { currentRole: '品牌设计师', experienceAreas: ['品牌设计'], skills: ['Figma'] },
    goals: { directions: ['设计 / 美术'], targetRoleIds: [], uncertain: false },
    location: { cities: ['上海'], remote: false },
    preferences: { workStyle: '团队协作', contentFocus: '内容', learningInvestment: '中等', incomeImportance: '中等' },
    completeness: 'complete',
    updatedAt: new Date().toISOString(),
  };
  const workspace = {
    schemaVersion: 2,
    selectedRoleIds: ['technical-artist'],
    comparisonRoleIds: [],
    comparisonDimensions: ['responsibilities', 'skills'],
    preferences: { region: '', workStyle: '', contentFocus: '', learningInvestment: '', incomeImportance: '', unknowns: [] },
    constraints: { mustHave: [], avoid: [] },
    savedFindings: [],
    preparationItems: [],
    interviewAttempts: [],
    activeTask: { module: 'explore', intent: 'explore', surfaceId: null, narrative: '了解技术美术', updatedAt: new Date().toISOString() },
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
  const understandingContext = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  await understandingContext.addInitScript(
    ({ profileSeed, workspaceSeed }) => {
      if (localStorage.getItem('r1-fixture-seeded-v1')) return;
      localStorage.setItem('tessera.career-lab.profile.v1', JSON.stringify(profileSeed));
      localStorage.setItem('tessera.career-lab.workspace.v1', JSON.stringify(workspaceSeed));
      localStorage.setItem('r1-fixture-seeded-v1', '1');
    },
    { profileSeed: profile, workspaceSeed: workspace },
  );
  const page = await understandingContext.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(`${appUrl}/workspace?stage=explore`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await page.locator('.tl-mode-switch').getByRole('button', { name: 'Live' }).click();
  await page.waitForTimeout(250);
  assert(liveConfigured, 'Live is configured for the real DeepSeek run');
  await page.getByLabel('描述你的职业任务').fill('我更喜欢创意和 UX 设计，但收入也重要，帮我了解技术美术');
  await page.getByLabel('描述你的职业任务').press('Enter');
  await page.waitForTimeout(500);
  await page.locator('.tl-intent-preview').getByRole('button', { name: '开始' }).click();
  await page.waitForFunction(
    () => document.querySelector('[data-testid="agent-meta"]')?.textContent?.includes('LIVE'),
    undefined,
    { timeout: 45_000 },
  );
  await page.waitForTimeout(700);
  assert((await page.locator('.tl-suggestions-note').innerText()).includes('推测'), 'Live response exposes new AI hypotheses');
  assert(Number((await page.getByRole('button', { name: /AI 理解/ }).innerText()).replace(/\D/g, '')) >= 2, 'understanding entry shows pending hypotheses');
  const firstSurfaceText = await page.locator('[data-testid="a2ui-surface"]').innerText();
  await shot(page, '04-live-suggestions.png');

  await page.locator('.tl-why-panel summary').click();
  await page.waitForTimeout(250);
  await page.locator('.tl-feedback-row').getByRole('button', { name: '部分同意' }).click();
  await page.locator('.tl-feedback-input').fill('我不想继续 UX，希望转 AI 产品；收入重要但不是唯一。');
  await page.locator('.tl-why-panel').getByRole('button', { name: '提交反馈' }).click();
  await page.waitForTimeout(300);
  assert((await page.locator('.tl-why-panel').innerText()).includes('反馈已记录'), 'conclusion feedback is recorded');
  await shot(page, '05-why-feedback.png');

  await page.getByRole('button', { name: /AI 理解/ }).click();
  await page.waitForTimeout(350);
  assert(await page.locator('.tl-understanding-drawer').isVisible(), 'AI understanding opens as a light drawer');
  assert((await page.locator('.tl-understanding-drawer').innerText()).includes('AI 推测'), 'hypotheses are labelled');
  const uxItem = page.locator('.tl-understanding-item').filter({ hasText: /UX|设计/i }).first();
  assert((await uxItem.count()) === 1, 'Live produced a UX/design hypothesis');
  await uxItem.getByRole('button', { name: '否定' }).click();
  await page.waitForTimeout(250);

  await page.locator('.tl-understanding-add-row select').selectOption('goals');
  await page.locator('.tl-understanding-add-row input').fill('希望转 AI 产品经理');
  await page.locator('.tl-understanding-add-row').getByRole('button', { name: '添加' }).click();
  await page.waitForTimeout(300);
  const goalItem = page.locator('.tl-understanding-item').filter({ hasText: '希望转 AI 产品经理' });
  assert((await goalItem.count()) === 1, 'user can add an explicit goal');
  assert((await goalItem.innerText()).includes('与 My Profile 的目标不一致'), 'conflict with Profile is surfaced');
  await shot(page, '06-understanding-conflict.png');
  await goalItem.getByRole('button', { name: '以最新表述为准' }).click();
  await page.waitForTimeout(350);
  const profileAfterCorrection = await local(page, 'tessera.career-lab.profile.v1');
  assert(profileAfterCorrection.goals.directions[0] === '希望转 AI 产品经理', 'explicit correction updates Profile');
  assert((await uxItem.locator('.tl-understanding-status').innerText()).includes('已否定'), 'rejected hypothesis stays rejected');
  await shot(page, '07-understanding-corrected.png');
  await page.locator('.tl-understanding-drawer').getByRole('button', { name: '完成', exact: true }).click();

  await page.getByLabel('描述你的职业任务').fill('结合我最新目标，判断技术美术是否仍适合我。请用可视化呈现。');
  await page.getByLabel('描述你的职业任务').press('Enter');
  await page.waitForTimeout(500);
  await page.locator('.tl-intent-preview').getByRole('button', { name: '开始' }).click();
  await page.waitForTimeout(1500);
  assert((await page.locator('[data-testid="clarify-card"]').count()) === 0, 'confirmed information is not asked again');
  await page.waitForFunction(
    () => {
      if (document.querySelector('.tl-agent-loading')) return false;
      const answer = document.querySelector('.tl-answer-inline')?.textContent ?? '';
      const surface = document.querySelector('[data-testid="a2ui-surface"]')?.textContent ?? '';
      return answer.includes('AI 产品经理') || surface.includes('AI 产品经理');
    },
    undefined,
    { timeout: 90_000 },
  );
  await page.waitForTimeout(500);
  const correctedAnswer = await page.locator('.tl-answer-inline').innerText().catch(() => '');
  const correctedSurface = await page.locator('[data-testid="a2ui-surface"]').innerText().catch(() => '');
  const correctedText = `${correctedAnswer}\n${correctedSurface}`;
  await shot(page, '08-live-corrected.png');
  assert(correctedText.includes('AI 产品经理'), 'corrected Live analysis carries the new goal');
  assert(correctedText.includes('技术美术'), 'corrected Live analysis reassesses the original role');
  assert(correctedText !== firstSurfaceText, 'corrected Live analysis produces a substantively different result');

  const contextAfterCorrection = await (async () => {
    await page.locator('.tl-agent-composer').getByRole('button', { name: '上下文与生成依据' }).click();
    await page.waitForTimeout(300);
    const text = await page.locator('.tl-context-drawer').innerText();
    await page.getByRole('button', { name: '关闭上下文' }).click();
    return text;
  })();
  assert(contextAfterCorrection.includes('希望转 AI 产品经理'), 'task context shows the confirmed goal');
  assert(contextAfterCorrection.includes('已否定'), 'task context surfaces the rejected hypothesis');

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const understandingAfterReload = await local(page, 'tessera.career-lab.understanding.v1');
  const profileAfterReload = await local(page, 'tessera.career-lab.profile.v1');
  assert(understandingAfterReload.items.some((item) => item.statement.includes('AI 产品经理') && item.status === 'confirmed'), 'confirmed goal persists');
  assert(understandingAfterReload.items.some((item) => /UX|设计/i.test(item.statement) && item.status === 'rejected'), 'rejected hypothesis persists');
  assert(profileAfterReload.goals.directions.includes('希望转 AI 产品经理'), 'profile correction persists after refresh');
  await page.locator('.tl-agent-composer').getByRole('button', { name: '上下文与生成依据' }).click();
  await page.waitForTimeout(300);
  assert((await page.locator('.tl-context-drawer').innerText()).includes('部分同意'), 'conclusion feedback survives refresh');
  await page.getByRole('button', { name: '关闭上下文' }).click();
  await page.getByRole('button', { name: /AI 理解/ }).click();
  await page.waitForTimeout(350);
  await shot(page, '09-understanding-reloaded.png');
  await page.locator('.tl-understanding-drawer').getByRole('button', { name: '完成', exact: true }).click();

  assert(pageErrors.length === 0, 'no page errors', { pageErrors });
  assert(consoleErrors.length === 0, 'no console errors', { consoleErrors });

  result = {
    ok: true,
    generatedAt: new Date().toISOString(),
    liveConfigured,
    assertions,
    screenshots,
    understanding: understandingAfterReload,
    profile: profileAfterCorrection,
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

await writeFile(path.join(root, 'evidence/r1-e2e.json'), JSON.stringify(result, null, 2));
if (!result.ok) {
  console.error('\nR1 E2E FAILED\n', result.error);
  process.exit(1);
}
console.log('\nR1 E2E PASSED');
console.log(JSON.stringify({ assertions: assertions.length, liveConfigured: result.liveConfigured, screenshots }, null, 2));
