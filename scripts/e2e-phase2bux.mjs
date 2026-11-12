#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = process.cwd();
const appUrl = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const apiUrl = process.env.API_URL ?? 'http://127.0.0.1:8787';
const chromePath = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const dir = path.join(root, 'evidence/screenshots/phase2bux');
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

async function workspaceState(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('tessera.career-lab.workspace.v1') || '{}'));
}

async function profileState(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('tessera.career-lab.profile.v1') || '{}'));
}

async function conversationState(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('tessera.career-lab.task-conversation.v1') || '{}'));
}

await mkdir(dir, { recursive: true });
let browser;
let liveConfigured = false;
let result;

try {
  const health = await fetch(`${apiUrl}/api/health`).then((response) => response.json());
  liveConfigured = Boolean(health.liveConfigured);

  browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  // U2: first visit has an empty workspace, no default role, and a secondary profile CTA.
  await page.goto(`${appUrl}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  const initialWorkspace = await workspaceState(page);
  assert(initialWorkspace.focusedRoleId == null, 'first visit has no focused role');
  assert(initialWorkspace.targetRoleId == null, 'first visit has no target role');
  assert((initialWorkspace.selectedRoleIds ?? []).length === 0, 'first visit has no selected roles');
  assert((initialWorkspace.comparisonRoleIds ?? []).length === 0, 'first visit has no comparison roles');
  assert((await page.locator('.tl-hero-card .tl-task-input').count()) === 1, 'natural-language input is the primary home entry');
  assert((await page.locator('.tl-home-status').innerText()).includes('你的工作台还是空的'), 'home shows empty workspace state');
  assert((await page.locator('.tl-home-profile').innerText()).includes('建立职业档案'), 'profile is offered as an auxiliary action');
  await shot(page, '01-home-first-visit.png');

  // U1: onboarding is skippable and records background/goals separately.
  await page.getByRole('button', { name: '建立职业档案' }).click();
  await page.waitForTimeout(250);
  assert(await page.locator('.tl-onboarding').isVisible(), 'onboarding opens as a sheet');
  await shot(page, '02-onboarding.png');
  await page.getByRole('button', { name: '在校学生' }).click();
  await page.getByRole('button', { name: '继续', exact: true }).click();
  await page.getByPlaceholder('例如：本科 / 硕士').fill('本科');
  await page.getByPlaceholder('例如：视觉传达 / 计算机').fill('视觉传达');
  await page.getByRole('button', { name: '继续', exact: true }).click();
  await page.getByPlaceholder('例如：品牌设计师 / 学生').fill('品牌设计师');
  await page.getByPlaceholder('用顿号或逗号分隔').fill('品牌设计、视觉');
  await page.getByPlaceholder('例如：Figma、SQL、写作').fill('Figma、Illustrator');
  await page.getByRole('button', { name: '继续', exact: true }).click();
  await page.getByRole('button', { name: '设计 / 美术' }).click();
  await page.getByRole('button', { name: '继续', exact: true }).click();
  await page.getByPlaceholder('例如：上海、杭州').fill('上海、杭州');
  await page.getByRole('button', { name: '完成', exact: true }).click();
  await page.waitForTimeout(700);
  const completedProfile = await profileState(page);
  assert(completedProfile.completeness === 'complete', 'onboarding stores a complete profile');
  assert(completedProfile.background.currentRole === '品牌设计师', 'profile keeps background separately');
  assert(completedProfile.goals.directions.includes('设计 / 美术'), 'profile keeps future goals separately');
  assert((await page.locator('.tl-home-profile').innerText()).includes('在校学生'), 'home reflects the established profile');
  assert((await page.locator('.tl-home-profile').innerText()).includes('目标：设计 / 美术'), 'home shows profile goals');
  await shot(page, '03-home-profile.png');

  // U1: My Profile is editable and persists independently.
  await page.locator('.tl-topbar').getByRole('button', { name: /My Profile/ }).click();
  await page.waitForTimeout(500);
  assert(await page.locator('.tl-profile-page').isVisible(), 'My Profile page opens');
  await shot(page, '04-my-profile.png');
  await page.locator('.tl-profile-section').first().getByRole('combobox').selectOption('career-changer');
  await page.getByRole('button', { name: '保存档案' }).click();
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const editedProfile = await profileState(page);
  assert(editedProfile.currentStage === 'career-changer', 'profile edit persists across reload');
  assert((await page.locator('.tl-profile-page').innerText()).includes('转岗中'), 'edited profile is visible after reload');

  // U2/U3: workspace has a prominent Agent composer, no right-corner search.
  await page.goto(`${appUrl}/workspace?stage=explore`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  assert((await page.locator('.tl-agent-composer').count()) === 1, 'Workspace has a primary Agent composer');
  assert((await page.locator('.tl-workspace-task-input').count()) === 0, 'old right-corner input is removed');
  assert((await page.locator('.tl-agent-composer').boundingBox())?.width > 600, 'Agent composer is visually primary');
  await shot(page, '05-workspace-agent-composer.png');

  // U3: intent preview, generation, and follow-up.
  const composerInput = page.getByLabel('描述你的职业任务');
  await composerInput.fill('了解技术美术');
  await composerInput.press('Enter');
  await page.waitForTimeout(700);
  assert(await page.locator('.tl-intent-preview').isVisible(), 'intent preview appears before generation');
  assert((await page.locator('.tl-intent-preview').innerText()).includes('将进入 探索'), 'intent preview explains the stage');
  assert((await page.locator('.tl-intent-preview').innerText()).includes('技术美术'), 'intent preview names the suggested role');
  await shot(page, '06-intent-preview.png');
  await page.locator('.tl-intent-preview').getByRole('button', { name: '开始' }).click();
  await page.waitForTimeout(1200);
  assert(await page.locator('[data-testid="a2ui-surface"]').isVisible(), 'A2UI surface renders after confirmation');
  assert((await page.locator('[data-testid="agent-meta"]').innerText()).includes('MOCK'), 'Mock mode is explicit');
  await shot(page, '07-workspace-surface.png');

  // U4: A2UI action and generation appear in task context.
  const compareButtons = page.locator('[data-testid="a2ui-surface"]').getByRole('button', { name: '加入比较' });
  if (await compareButtons.count()) {
    await compareButtons.first().click();
    await page.waitForTimeout(600);
  }
  await page.locator('.tl-agent-composer').getByRole('button', { name: '上下文与生成依据' }).click();
  await page.waitForTimeout(400);
  const contextText = await page.locator('.tl-context-drawer').innerText();
  assert(contextText.includes('对话与操作'), 'task context shows conversation timeline');
  assert(contextText.includes('我'), 'task context includes user message');
  assert(contextText.includes('加入比较') || contextText.includes('查看了'), 'task context includes A2UI action');
  assert(contextText.includes('Tessera 生成'), 'task context includes generation event');
  assert(contextText.includes('本次使用的上下文'), 'task context shows profile/workspace usage');
  assert(contextText.includes('品牌设计师') || contextText.includes('转岗中'), 'task context includes current profile');
  await shot(page, '08-task-context.png');

  // U3: adjust task seeds the composer; follow-up chips create an intent preview.
  await page.getByRole('button', { name: '关闭上下文' }).click();
  await page.waitForTimeout(250);
  await page.locator('.tl-agent-composer').getByRole('button', { name: '调整任务' }).click();
  await page.waitForTimeout(250);
  assert((await composerInput.inputValue()).length > 0, 'adjust task seeds the composer');
  await page.locator('.tl-agent-quick-row').getByRole('button', { name: '看看需要哪些技能' }).click();
  await page.waitForTimeout(500);
  assert(await page.locator('.tl-intent-preview').isVisible(), 'follow-up chip creates a new intent preview');
  await page.locator('.tl-intent-preview').getByRole('button', { name: '取消' }).click();
  await page.waitForTimeout(200);

  // New task vs new workspace.
  const beforeTask = await workspaceState(page);
  await page.getByRole('button', { name: /工作台摘要/ }).click();
  await page.waitForTimeout(300);
  await shot(page, '09-new-task-vs-new-workspace.png');
  await page.getByRole('button', { name: /新任务（保留职业/ }).click();
  await page.waitForTimeout(600);
  const afterTaskWorkspace = await workspaceState(page);
  const afterTaskConversation = await conversationState(page);
  assert(
    JSON.stringify(afterTaskWorkspace.comparisonRoleIds) === JSON.stringify(beforeTask.comparisonRoleIds),
    'new task preserves comparison set',
  );
  assert(afterTaskConversation.events.length === 0, 'new task starts a fresh conversation');

  await page.getByRole('button', { name: /工作台摘要/ }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: '新工作台（清空工作台）' }).click();
  await page.waitForTimeout(250);
  assert((await page.locator('.tl-reset-confirm').innerText()).includes('My Profile 会保留'), 'new workspace confirm explains profile preservation');
  await page.getByRole('button', { name: '清空并新建' }).click();
  await page.waitForTimeout(800);
  const afterWorkspaceReset = await workspaceState(page);
  const profileAfterReset = await profileState(page);
  assert((afterWorkspaceReset.selectedRoleIds ?? []).length === 0, 'new workspace clears role selections');
  assert((afterWorkspaceReset.comparisonRoleIds ?? []).length === 0, 'new workspace clears comparison set');
  assert(profileAfterReset.completeness === 'complete', 'new workspace preserves My Profile');
  await shot(page, '10-new-workspace.png');

  // Live: the same primary composer and profile context are used.
  if (liveConfigured) {
    await page.locator('.tl-mode-switch').getByRole('button', { name: 'Live' }).click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /技术美术/ }).first().click();
    await page.waitForTimeout(500);
    await page.getByLabel('描述你的职业任务').fill('了解技术美术，结合我的背景告诉我是否值得继续');
    await page.getByLabel('描述你的职业任务').press('Enter');
    await page.waitForTimeout(700);
    await page.locator('.tl-intent-preview').getByRole('button', { name: '开始' }).click();
    await page.waitForFunction(
      () => document.querySelector('[data-testid="agent-meta"]')?.textContent?.includes('LIVE'),
      undefined,
      { timeout: 45_000 },
    );
    const liveMeta = await page.locator('[data-testid="agent-meta"]').innerText();
    assert(liveMeta.includes('LIVE'), 'real Live call renders LIVE metadata');
    assert(liveMeta.includes('tokens'), 'real Live metadata includes token usage');
    assert(liveMeta.includes('ms'), 'real Live metadata includes latency');
    await shot(page, '11-live-surface.png');
    await page.locator('.tl-agent-composer').getByRole('button', { name: '上下文与生成依据' }).click();
    await page.waitForTimeout(400);
    assert((await page.locator('.tl-context-drawer').innerText()).includes('LIVE'), 'task context records the Live generation');
    await shot(page, '12-live-context.png');
    await page.getByRole('button', { name: '关闭上下文' }).click();
  } else {
    console.log('· Live not configured; skipping real Live branch');
  }

  // U1/U2 isolation: clearing Profile must not clear Workspace.
  if ((await workspaceState(page)).comparisonRoleIds.length === 0) {
    await page.locator('.tl-mode-switch').getByRole('button', { name: 'Mock' }).click();
    await page.waitForTimeout(250);
    await page.goto(`${appUrl}/workspace?stage=explore`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: /技术美术/ }).first().click();
    await page.waitForTimeout(700);
    const add = page.getByRole('button', { name: '加入比较' });
    if (await add.count()) {
      await add.first().click();
      await page.waitForTimeout(500);
    }
  }
  const comparisonBeforeProfileClear = (await workspaceState(page)).comparisonRoleIds;
  assert(comparisonBeforeProfileClear.length > 0, 'workspace has comparison data before clearing profile');
  await page.locator('.tl-topbar').getByRole('button', { name: /My Profile/ }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: '清空整个档案' }).click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: '清空档案' }).click();
  await page.waitForTimeout(400);
  await page.goto(`${appUrl}/workspace?stage=compare`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const workspaceAfterProfileClear = await workspaceState(page);
  assert(
    JSON.stringify(workspaceAfterProfileClear.comparisonRoleIds) === JSON.stringify(comparisonBeforeProfileClear),
    'clearing My Profile does not clear Workspace data',
  );
  await shot(page, '13-profile-cleared-workspace-kept.png');

  // Skipping the whole onboarding must not block exploration or resurrect a profile.
  await page.locator('.tl-topbar').getByRole('button', { name: /My Profile/ }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: '重新走建档引导' }).click();
  await page.waitForTimeout(250);
  for (let index = 0; index < 5; index += 1) {
    await page.getByRole('button', { name: '跳过本步' }).click();
    await page.waitForTimeout(150);
  }
  const skippedProfile = await profileState(page);
  assert(skippedProfile.completeness === 'empty', 'all onboarding steps can be skipped without creating a profile');
  await shot(page, '14-onboarding-skipped.png');

  assert(pageErrors.length === 0, 'no page errors', { pageErrors });
  assert(consoleErrors.length === 0, 'no console errors', { consoleErrors });

  result = {
    ok: true,
    generatedAt: new Date().toISOString(),
    liveConfigured,
    assertions,
    screenshots,
    finalProfile: await profileState(page),
    finalWorkspace: await workspaceState(page),
    consoleErrors,
    pageErrors,
  };
} catch (error) {
  result = {
    ok: false,
    generatedAt: new Date().toISOString(),
    liveConfigured,
    error: error instanceof Error ? `${error.message}\n${error.stack}` : String(error),
    assertions,
    screenshots,
    consoleErrors,
    pageErrors,
  };
} finally {
  if (browser) await browser.close();
}

await writeFile(path.join(root, 'evidence/phase2bux-e2e.json'), JSON.stringify(result, null, 2));
if (!result.ok) {
  console.error('\nPHASE 2B-UX E2E FAILED\n', result.error);
  process.exit(1);
}
console.log('\nPHASE 2B-UX E2E PASSED');
console.log(JSON.stringify({ assertions: assertions.length, liveConfigured, screenshots }, null, 2));
