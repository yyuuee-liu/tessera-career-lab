#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = process.cwd();
const appUrl = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const chromePath = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const dir = path.join(root, 'evidence/screenshots/ux');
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
  const file = path.join(dir, name);
  await page.screenshot({ path: file, fullPage: true });
  screenshots.push(path.relative(root, file));
  console.log(`✓ screenshot ${name}`);
}

async function workspaceState(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('tessera.career-lab.workspace.v1') || '{}'));
}

await mkdir(dir, { recursive: true });
let browser;
let result;

try {
  browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });

  // 1440 shell and home
  const context1440 = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const page = await context1440.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(`${appUrl}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  const homeBox = await page.locator('.tl-home').boundingBox();
  assert(Boolean(homeBox && Math.abs(homeBox.width - 1280) < 1), 'home shell is 1280px wide at 1440', homeBox);
  assert((await page.evaluate(() => document.documentElement.scrollWidth)) === 1440, 'home has no horizontal overflow at 1440');
  await shot(page, '01-home-1440.png');

  // 1920 home
  const context1920 = await browser.newContext({ viewport: { width: 1920, height: 1100 } });
  const page1920 = await context1920.newPage();
  page1920.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page1920.on('pageerror', (error) => pageErrors.push(error.message));
  await page1920.goto(`${appUrl}/`, { waitUntil: 'networkidle' });
  await page1920.waitForTimeout(700);
  const homeBox1920 = await page1920.locator('.tl-home').boundingBox();
  assert(Boolean(homeBox1920 && Math.abs(homeBox1920.width - 1280) < 1), 'home shell is 1280px wide at 1920', homeBox1920);
  assert(homeBox1920.x === 320, 'home is centered at 1920');
  assert((await page1920.evaluate(() => document.documentElement.scrollWidth)) === 1920, 'home has no horizontal overflow at 1920');
  await shot(page1920, '02-home-1920.png');

  // Explore and batch selection
  await page.goto(`${appUrl}/workspace?stage=explore`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const workspaceBox = await page.locator('.tl-workspace-main').boundingBox();
  assert(Boolean(workspaceBox && Math.abs(workspaceBox.width - 1280) < 1), 'workspace shell is 1280px wide');
  assert((await page.evaluate(() => document.documentElement.scrollWidth)) === 1440, 'workspace has no horizontal overflow at 1440');
  await shot(page, '03-explore-1440.png');

  const tech = page.locator('.tl-explore-role-row').filter({ hasText: '技术美术' }).first();
  const game = page.locator('.tl-explore-role-row').filter({ hasText: '游戏策划' }).first();

  // Three operations must be distinct.
  await tech.getByRole('button', { name: '收藏', exact: true }).click();
  await page.waitForTimeout(150);
  let state = await workspaceState(page);
  assert(state.selectedRoleIds.includes('technical-artist'), 'favorite adds a career to saved/favorite set');
  assert(!state.comparisonRoleIds.includes('technical-artist'), 'favorite does not add to comparison');
  assert(state.targetRoleId == null, 'favorite does not set target');

  await tech.getByRole('button', { name: '加入比较' }).click();
  await page.waitForTimeout(150);
  state = await workspaceState(page);
  assert(state.comparisonRoleIds.includes('technical-artist'), 'add-to-compare is independent from favorite');
  assert(state.focusedRoleId == null, 'adding to compare does not silently focus the role');
  await tech.getByRole('button', { name: '设为目标' }).click();
  await page.waitForTimeout(200);
  state = await workspaceState(page);
  assert(state.targetRoleId === 'technical-artist', 'set-target is independent from compare/favorite');

  await game.getByRole('button', { name: '加入比较' }).click();
  await page.waitForTimeout(300);
  const tray = page.locator('[data-testid="candidate-tray"]');
  assert((await tray.innerText()).includes('已选 2 个职业'), 'candidate tray counts the batch');
  assert((await workspaceState(page)).selectedRoleIds.length === 1, 'batch compare does not silently add favorites');
  assert(await tray.getByRole('button', { name: /开始比较/ }).isEnabled(), 'start compare is enabled at 2 candidates');
  await shot(page, '04-explore-batch-selection.png');

  assert(page.url().includes('stage=explore'), 'batch selection stays in Explore before starting');
  const dimensionsBeforeCompare = (await workspaceState(page)).comparisonDimensions;
  await tray.getByRole('button', { name: /开始比较/ }).click();
  await page.waitForTimeout(900);
  assert(page.url().includes('stage=compare'), 'explicit start compare enters Compare');
  assert((await page.locator('.tl-stage-rail .tl-stage-step.is-active').innerText()).includes('比较'), 'stage rail follows Compare');
  await shot(page, '05-compare.png');

  // Compare inline add
  const addButton = page.locator('[data-testid="compare-add-role"]');
  await addButton.click();
  await page.waitForTimeout(250);
  assert(await page.locator('.tl-picker-card').isVisible(), 'add-role opens an inline picker');
  assert(page.url().includes('stage=compare'), 'opening add picker does not navigate');
  await shot(page, '06-compare-add-picker.png');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  assert((await page.locator('.tl-picker-card').count()) === 0, 'picker closes with Escape');

  await addButton.click();
  await page.waitForTimeout(200);
  await page.getByLabel('搜索要添加的职业').fill('AI 产品经理');
  await page.waitForTimeout(200);
  await page.locator('.tl-picker-item').filter({ hasText: 'AI 产品经理' }).first().click();
  await page.waitForTimeout(500);
  state = await workspaceState(page);
  assert(state.comparisonRoleIds.includes('ai-product-manager'), 'picker adds a role in place');
  assert(page.url().includes('stage=compare'), 'adding a role does not jump stages');
  assert(JSON.stringify(state.comparisonDimensions) === JSON.stringify(dimensionsBeforeCompare), 'adding a role preserves dimensions');
  assert((await page.locator('.tl-chip--compare').count()) === 3, 'three comparison chips visible');
  await shot(page, '07-compare-after-add.png');

  // Remove and replace preserve dimensions
  await page.locator('.tl-chip--compare').filter({ hasText: 'AI 产品经理' }).getByRole('button', { name: /移除/ }).click();
  await page.waitForTimeout(300);
  state = await workspaceState(page);
  assert(!state.comparisonRoleIds.includes('ai-product-manager'), 'remove works in place');
  assert(JSON.stringify(state.comparisonDimensions) === JSON.stringify(dimensionsBeforeCompare), 'remove preserves dimensions');

  await page.locator('.tl-chip--compare').filter({ hasText: '游戏策划' }).getByRole('button', { name: /替换/ }).click();
  await page.waitForTimeout(250);
  assert(await page.locator('.tl-picker-card').isVisible(), 'replace opens inline picker');
  await page.getByLabel('搜索要添加的职业').fill('AI 产品经理');
  await page.waitForTimeout(200);
  await page.locator('.tl-picker-item').filter({ hasText: 'AI 产品经理' }).first().click();
  await page.waitForTimeout(500);
  state = await workspaceState(page);
  assert(state.comparisonRoleIds.includes('ai-product-manager'), 'replace inserts the new role');
  assert(!state.comparisonRoleIds.includes('game-designer'), 'replace removes the old role');
  assert(JSON.stringify(state.comparisonDimensions) === JSON.stringify(dimensionsBeforeCompare), 'replace preserves dimensions');
  assert(page.url().includes('stage=compare'), 'replace does not jump stages');
  await shot(page, '08-compare-replaced.png');

  // Radar interactions
  const radar = page.locator('[data-testid="radar-prototype"]');
  assert(await radar.isVisible(), 'radar prototype is present');
  assert((await radar.innerText()).includes('DEMO'), 'radar clearly labels Demo data');
  assert((await radar.innerText()).includes('非事实'), 'radar shows non-fact boundary');
  assert((await radar.locator('.tl-radar-role').count()) >= 2, 'radar role switching is available');
  assert((await radar.locator('.tl-radar-dimension').count()) >= 3, 'radar dimension toggles are available');
  const firstDimension = radar.locator('.tl-radar-dimension').first();
  await firstDimension.click();
  await page.waitForTimeout(200);
  assert((await radar.locator('[data-testid="radar-detail"]').innerText()).length > 20, 'radar shows metric definition/source');
  await radar.locator('.tl-radar-role').first().click();
  await page.waitForTimeout(200);
  await shot(page, '09-radar.png');

  // 1920 compare shell (same state, resized viewport)
  await page.setViewportSize({ width: 1920, height: 1100 });
  await page.waitForTimeout(350);
  const compareBox1920 = await page.locator('.tl-workspace-main').boundingBox();
  assert(Boolean(compareBox1920 && Math.abs(compareBox1920.width - 1280) < 1), 'compare shell is 1280px wide at 1920');
  assert(compareBox1920.x === 320, 'compare is centered at 1920');
  assert((await page.evaluate(() => document.documentElement.scrollWidth)) === 1920, 'compare has no horizontal overflow at 1920');
  await shot(page, '11-compare-1920.png');

  // 1920 workspace/compare shell
  await page1920.goto(`${appUrl}/workspace?stage=explore`, { waitUntil: 'networkidle' });
  await page1920.waitForTimeout(800);
  const workspaceBox1920 = await page1920.locator('.tl-workspace-main').boundingBox();
  assert(Boolean(workspaceBox1920 && Math.abs(workspaceBox1920.width - 1280) < 1), 'workspace shell is 1280px wide at 1920');
  assert(workspaceBox1920.x === 320, 'workspace is centered at 1920');
  assert((await page1920.evaluate(() => document.documentElement.scrollWidth)) === 1920, 'workspace has no horizontal overflow at 1920');
  await shot(page1920, '10-workspace-1920.png');

  await page1920.goto(`${appUrl}/profile`, { waitUntil: 'networkidle' });
  await page1920.waitForTimeout(500);
  const profileBox1920 = await page1920.locator('.tl-profile-page').boundingBox();
  assert(Boolean(profileBox1920 && Math.abs(profileBox1920.width - 1280) < 1), 'profile shell is 1280px wide at 1920');
  assert(profileBox1920.x === 320, 'profile is centered at 1920');
  assert((await page1920.evaluate(() => document.documentElement.scrollWidth)) === 1920, 'profile has no horizontal overflow at 1920');
  await shot(page1920, '12-profile-1920.png');

  assert(pageErrors.length === 0, 'no page errors', { pageErrors });
  assert(consoleErrors.length === 0, 'no console errors', { consoleErrors });

  result = {
    ok: true,
    generatedAt: new Date().toISOString(),
    assertions,
    screenshots,
    finalComparison: (await workspaceState(page)).comparisonRoleIds,
    dimensions: dimensionsBeforeCompare,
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

await writeFile(path.join(root, 'evidence/ux-stabilization.json'), JSON.stringify(result, null, 2));
if (!result.ok) {
  console.error('\nUX STABILIZATION E2E FAILED\n', result.error);
  process.exit(1);
}
console.log('\nUX STABILIZATION E2E PASSED');
console.log(JSON.stringify({ assertions: assertions.length, screenshots }, null, 2));
