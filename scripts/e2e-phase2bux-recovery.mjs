#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = process.cwd();
const appUrl = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const dir = path.join(root, 'evidence/screenshots/phase2bux');
const screenshots = [];
const assertions = [];

function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
  assertions.push({ message, at: new Date().toISOString() });
  console.log(`✓ ${message}`);
}

await mkdir(dir, { recursive: true });
const previous = JSON.parse(await readFile(path.join(root, 'evidence/phase2bux-e2e.json'), 'utf8'));
const workspace = previous.finalWorkspace;
const profile = {
  schemaVersion: 1,
  currentStage: 'student',
  education: { level: '本科', field: '视觉传达' },
  background: { currentRole: '品牌设计师', experienceAreas: ['品牌设计'], skills: ['Figma'] },
  goals: { directions: ['设计 / 美术'], targetRoleIds: [], uncertain: false },
  location: { cities: ['上海'], remote: false },
  preferences: { workStyle: '团队协作', contentFocus: '内容', learningInvestment: '中等', incomeImportance: '中等' },
  completeness: 'complete',
  updatedAt: new Date().toISOString(),
};

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
await context.addInitScript(
  ({ workspaceSeed, profileSeed }) => {
    localStorage.setItem('tessera.career-lab.workspace.v1', JSON.stringify(workspaceSeed));
    localStorage.setItem('tessera.career-lab.profile.v1', JSON.stringify(profileSeed));
  },
  { workspaceSeed: workspace, profileSeed: profile },
);
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));

async function shot(name) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
  const file = path.join(dir, name);
  await page.screenshot({ path: file, fullPage: true });
  screenshots.push(path.relative(root, file));
  console.log(`✓ screenshot ${name}`);
}

let result;
try {
  await page.goto(`${appUrl}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  const homeText = await page.locator('.tl-home-status').innerText();
  assert(homeText.includes('继续上次的工作'), 'home distinguishes an existing workspace');
  assert((await page.getByRole('button', { name: /继续 / }).count()) === 1, 'home offers continue');
  assert((await page.getByRole('button', { name: /新任务/ }).count()) === 1, 'home offers a new task that preserves the workspace');
  assert((await page.getByRole('button', { name: /新工作台/ }).count()) === 1, 'home offers a new workspace');
  assert((await page.locator('.tl-home-profile').innerText()).includes('品牌设计师') === false, 'home profile banner uses summary without leaking all fields');
  await shot('15-home-with-history.png');

  await page.getByRole('button', { name: /继续 / }).click();
  await page.waitForTimeout(900);
  assert((await page.locator('.tl-agent-composer').count()) === 1, 'continue opens the workspace with the primary composer');

  const input = page.getByLabel('描述你的职业任务');
  await input.fill('了解技术美术');
  await input.press('Enter');
  await page.waitForTimeout(500);
  await page.locator('.tl-intent-preview').getByRole('button', { name: '开始' }).click();
  await page.waitForTimeout(1200);
  await page.locator('.tl-agent-composer').getByRole('button', { name: '上下文与生成依据' }).click();
  await page.waitForTimeout(300);
  const beforeReload = await page.locator('.tl-timeline-item').count();
  assert(beforeReload >= 3, 'task conversation has user, generation, and intent events');

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await page.locator('.tl-agent-composer').getByRole('button', { name: '上下文与生成依据' }).click();
  await page.waitForTimeout(300);
  const afterReload = await page.locator('.tl-timeline-item').count();
  const recoveredContext = await page.locator('.tl-context-drawer').innerText();
  assert(afterReload >= beforeReload, 'task conversation and state recover after reload');
  assert(recoveredContext.includes('了解技术美术'), 'the original task message recovers after reload');
  assert(recoveredContext.includes('品牌设计师'), 'profile context recovers after reload');
  assert((await page.evaluate(() => JSON.parse(localStorage.getItem('tessera.career-lab.workspace.v1') || '{}').comparisonRoleIds.length)) > 0, 'workspace data recovers after reload');
  await shot('16-task-context-reloaded.png');
  assert(pageErrors.length === 0, 'no page errors during recovery');

  result = { ok: true, assertions, screenshots, pageErrors };
} catch (error) {
  result = { ok: false, error: error instanceof Error ? error.stack : String(error), assertions, screenshots, pageErrors };
} finally {
  await browser.close();
}

await writeFile(path.join(root, 'evidence/phase2bux-recovery.json'), JSON.stringify(result, null, 2));
if (!result.ok) {
  console.error('\nRECOVERY E2E FAILED\n', result.error);
  process.exit(1);
}
console.log('\nRECOVERY E2E PASSED');
console.log(JSON.stringify({ assertions: assertions.length, screenshots }, null, 2));
