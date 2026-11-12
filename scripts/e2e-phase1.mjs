#!/usr/bin/env node
/**
 * Phase 1 acceptance evidence for the single Career Workspace architecture.
 *
 * Requires both dev servers. Run: node scripts/e2e-phase1.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = process.cwd();
const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const evidenceDir = path.join(root, 'evidence');
const screenshotsDir = path.join(evidenceDir, 'screenshots/phase1');

const screenshots = [];
const assertions = [];
const consoleErrors = [];
const pageErrors = [];
const interactions = [];

function assert(condition, message, detail = undefined) {
  if (!condition) throw new Error(`Assertion failed: ${message}${detail ? ` — ${JSON.stringify(detail)}` : ''}`);
  assertions.push({ message, at: new Date().toISOString() });
  console.log(`✓ ${message}`);
}

function note(message, detail = undefined) {
  interactions.push({ message, at: new Date().toISOString(), detail });
  console.log(`· ${message}`);
}

async function shot(page, name) {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelector('.tl-toast button')?.click();
  });
  await page.waitForTimeout(250);
  const file = path.join(screenshotsDir, name);
  await page.screenshot({ path: file, fullPage: true });
  screenshots.push(path.relative(root, file));
  console.log(`✓ screenshot ${name}`);
}

async function readWorkspace(page) {
  return page.evaluate(() =>
    JSON.parse(localStorage.getItem('tessera.career-lab.workspace.v1')),
  );
}

async function waitForWorkspace(page, predicate, timeout = 7000) {
  await page.waitForFunction(
    (predicateSource) => {
      const raw = localStorage.getItem('tessera.career-lab.workspace.v1');
      if (!raw) return false;
      try {
        const workspace = JSON.parse(raw);
        // eslint-disable-next-line no-new-func
        return new Function('workspace', `return (${predicateSource});`)(workspace);
      } catch {
        return false;
      }
    },
    predicate.toString(),
    { timeout },
  );
}

async function stage(page, label) {
  await page
    .locator('.tl-stage-rail button')
    .filter({ hasText: label })
    .click();
  await page.waitForTimeout(900);
}

await mkdir(screenshotsDir, { recursive: true });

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

  // ------------------------------------------------------------ first visit
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const homeText = await page.locator('body').innerText();
  assert(homeText.includes('你想了解什么职业'), 'home explains the product positioning');
  assert(homeText.includes('Mock 示例数据'), 'home labels the dataset as mock');
  assert((await page.locator('.tl-home-stage').count()) === 4, 'home exposes all four workflow stages');
  assert((await page.locator('.tl-stage-rail').count()) === 0, 'home has no four-page primary navigation');
  assert((await page.getByLabel('描述你的职业任务').count()) === 1, 'home has a natural-language task input');
  await shot(page, '01-home.png');

  // ------------------------------------------------------- explore workspace
  await page.getByLabel('描述你的职业任务').fill('了解技术美术');
  await page.getByRole('button', { name: '开始', exact: true }).click();
  await page.waitForSelector('.tl-intent-preview');
  await page.locator('.tl-intent-preview').getByRole('button', { name: '开始' }).click();
  await page.waitForFunction(() => location.pathname === '/workspace');
  await page.waitForSelector('[data-testid="a2ui-surface"]');
  await page.waitForTimeout(900);

  assert(page.url().includes('stage=explore'), 'intent routing lands in Explore');
  assert((await page.locator('.tl-taskline').innerText()).includes('了解技术美术'), 'current task preserves the user narrative');
  assert((await page.locator('[data-testid="a2ui-surface"]').innerText()).includes('技术美术'), 'Explore A2UI profile rendered');
  assert((await page.locator('.evidence-chip').count()) >= 1, 'custom EvidenceChip rendered in A2UI surface');
  await shot(page, '02-explore.png');

  await page.locator('[data-testid="a2ui-surface"]').getByRole('button', { name: '加入比较' }).click();
  await waitForWorkspace(page, (workspace) => workspace.comparisonRoleIds.includes('technical-artist'));
  assert((await readWorkspace(page)).comparisonRoleIds.includes('technical-artist'), 'Explore action added role to comparison');

  await page.getByPlaceholder('搜索职业或别名，如 TA').fill('游戏策划');
  await page.locator('.tl-role-item').filter({ hasText: '游戏策划' }).first().click();
  await page.waitForTimeout(900);
  await page.locator('[data-testid="a2ui-surface"]').getByRole('button', { name: '加入比较' }).click();
  await waitForWorkspace(page, (workspace) => workspace.comparisonRoleIds.includes('game-designer'));
  await stage(page, '比较');
  await page.waitForSelector('[data-testid="a2ui-surface"]');
  const compareText = await page.locator('[data-testid="a2ui-surface"]').innerText();
  assert(compareText.includes('技术美术') && compareText.includes('游戏策划'), 'Compare surface contains both selected roles');
  assert(compareText.includes('职责') && compareText.includes('技能'), 'Compare surface contains dimension rows');
  await shot(page, '03-compare.png');

  // ------------------------------------------------------------- decide
  await stage(page, '决策');
  await page.waitForSelector('[data-testid="a2ui-surface"]');
  const inputs = page.locator('[data-testid="a2ui-surface"] input');
  assert((await inputs.count()) >= 5, 'Decide preferences render as A2UI TextFields');
  await inputs.nth(2).fill('工具');
  await waitForWorkspace(page, (workspace) => workspace.preferences.contentFocus === '工具');
  await page.waitForTimeout(500);
  assert((await page.locator('.tl-stale-banner').count()) >= 1, 'changing preferences marks Decide analysis stale');
  await page.locator('.tl-stale-banner button').click();
  await page.waitForTimeout(1200);
  const updatedDecideText = await page.locator('[data-testid="a2ui-surface"]').innerText();
  assert(updatedDecideText.includes('内容偏好：工具'), 'regenerated decision analysis uses the new preference');
  assert(updatedDecideText.includes('满足'), 'decision analysis reports met / unknown explicitly');

  await page.locator('[data-testid="a2ui-surface"] textarea').fill('我更看重能否参与工具链和创作流程。');
  await page.getByRole('button', { name: '保存决策依据' }).click();
  await waitForWorkspace(page, (workspace) => workspace.savedFindings.length >= 1);
  assert((await readWorkspace(page)).savedFindings.length >= 1, 'decision note saved into Workspace State');
  await shot(page, '04-decide.png');

  // ------------------------------------------------------------ prepare
  await stage(page, '准备');
  await page.waitForSelector('[data-testid="a2ui-surface"]');
  await page.waitForTimeout(700);
  const prepareText = await page.locator('[data-testid="a2ui-surface"]').innerText();
  assert(prepareText.includes('准备清单'), 'Prepare renders an A2UI checklist');
  assert((await page.locator('[data-testid="a2ui-surface"] input[type="checkbox"]').count()) === 5, 'Prepare checklist has five items');
  const beforePrep = await readWorkspace(page);
  await page.locator('[data-testid="a2ui-surface"] input[type="checkbox"]').first().check();
  await waitForWorkspace(page, (workspace) => workspace.preparationItems.some((item) => item.done));
  const afterPrep = await readWorkspace(page);
  assert(afterPrep.preparationItems.some((item) => item.done), 'checklist completion writes back to Workspace State');
  assert(beforePrep.targetRoleId === afterPrep.targetRoleId, 'target role remains stable while checking items');
  await shot(page, '05-prepare.png');

  // ---------------------------------------------------------- workbench
  await page.getByRole('button', { name: /工作台摘要/ }).click();
  await page.waitForSelector('.tl-drawer');
  const drawerText = await page.locator('.tl-drawer').innerText();
  assert(drawerText.includes('工作台摘要') && drawerText.includes('决策依据'), 'workbench drawer exposes retained information');
  await shot(page, '06-workbench.png');
  await page.locator('.tl-drawer .tl-icon-button').click();

  // ----------------------------------------------------------- reload
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="a2ui-surface"]');
  await page.waitForTimeout(900);
  const restored = await readWorkspace(page);
  assert(restored.activeStage === 'prepare', 'reload restores active stage');
  assert(restored.savedFindings.length >= 1, 'reload restores saved decision note');
  assert(restored.preparationItems.some((item) => item.done), 'reload restores checklist progress');
  assert((await page.locator('[data-testid="a2ui-surface"] input[type="checkbox"]').first().isChecked()), 'reload restores checked A2UI checkbox');
  assert(page.url().includes('stage=prepare'), 'reload keeps the stage in the URL');
  await shot(page, '07-after-reload.png');

  // ------------------------------------------------------- backtrack
  await stage(page, '决策');
  await page.waitForSelector('[data-testid="a2ui-surface"]');
  await page.waitForTimeout(700);
  const beforeBacktrack = await readWorkspace(page);
  assert(beforeBacktrack.comparisonRoleIds.length === 2, 'both compared roles are available before backtracking');

  // Remove one role while Decide stays mounted. The analysis must not be
  // silently replaced; it becomes stale and keeps the saved decision note.
  await page.getByRole('button', { name: /工作台摘要/ }).click();
  await page.waitForSelector('.tl-drawer');
  const drawerRole = page.locator('.tl-drawer .tl-role-row').first();
  const removedRoleName = (await drawerRole.innerText()).replace('移除', '').trim();
  await drawerRole.locator('button').click();
  await page.locator('.tl-drawer .tl-icon-button').click();
  await page.waitForTimeout(700);
  const backtrack = await readWorkspace(page);
  assert(backtrack.comparisonRoleIds.length === 1, 'workbench edit updates shared comparison state');
  assert(backtrack.savedFindings.length >= 1, 'workbench edit does not delete saved decision note');
  assert((await page.locator('.tl-stale-banner').count()) >= 1, 'upstream edit marks Decide as stale');
  await shot(page, '08-backtrack.png');
  note('backtracking', { removedRoleName, comparisonRoleIds: backtrack.comparisonRoleIds });

  // Removing the final comparison role leaves an actionable empty stage, not
  // a locked one, and still keeps the decision note.
  await stage(page, '比较');
  await page.locator('.tl-compare-roles .tl-chip--removable button[aria-label^="移除"]').first().click();
  await page.waitForTimeout(700);
  await stage(page, '决策');
  await page.waitForTimeout(700);
  const emptyBacktrack = await readWorkspace(page);
  assert(emptyBacktrack.comparisonRoleIds.length === 0, 'comparison set can be emptied');
  assert(emptyBacktrack.savedFindings.length >= 1, 'empty comparison keeps the saved decision note');

  // ------------------------------------------- duplicate action (server)
  const duplicateResult = await page.evaluate(async () => {
    const sessionId = localStorage.getItem('tessera.career-lab.session.v1');
    const workspace = JSON.parse(localStorage.getItem('tessera.career-lab.workspace.v1'));
    const action = {
      sessionId,
      surfaceId: 'stage-explore-e2e',
      name: 'add_to_compare',
      sourceComponentId: 'e2e',
      context: { roleId: 'ux-designer' },
      timestamp: new Date().toISOString(),
      actionId: 'e2e-duplicate-action',
      baseRevision: 0,
      surfaceEpoch: 0,
      workspace,
    };
    const run = async () => {
      const response = await fetch('/api/action', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(action),
      });
      return response.json();
    };
    const first = await run();
    const second = await run();
    return {
      firstDedup: first.deduplicated ?? false,
      secondDedup: second.deduplicated ?? false,
      firstRevision: first.serverRevision,
      secondRevision: second.serverRevision,
      firstCompare: first.workspace?.comparisonRoleIds,
      secondCompare: second.workspace?.comparisonRoleIds,
    };
  });
  assert(duplicateResult.firstDedup === false, 'first action is applied');
  assert(duplicateResult.secondDedup === true, 'duplicate action is deduplicated by the agent');
  assert(duplicateResult.firstRevision === duplicateResult.secondRevision, 'duplicate action does not bump server revision');

  // ------------------------------------------- duplicate interaction (client)
  await stage(page, '探索');
  await page.waitForTimeout(700);
  const beforeDuplicateClick = (await readWorkspace(page)).comparisonRoleIds.length;
  await page.getByPlaceholder('搜索职业或别名，如 TA').fill('AI 美术模型评测');
  await page.locator('.tl-role-item').filter({ hasText: 'AI 美术模型评测' }).first().click();
  await page.waitForTimeout(900);
  const addButton = page.locator('[data-testid="a2ui-surface"]').getByRole('button', { name: '加入比较' });
  await addButton.click();
  await addButton.click();
  await page.waitForTimeout(900);
  const afterDuplicateClick = await readWorkspace(page);
  assert(
    afterDuplicateClick.comparisonRoleIds.length <= beforeDuplicateClick + 1,
    'repeated client clicks do not duplicate a comparison role',
    { beforeDuplicateClick, after: afterDuplicateClick.comparisonRoleIds },
  );

  // --------------------------------------- out-of-order surface response
  const raceContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const racePage = await raceContext.newPage();
  racePage.on('pageerror', (error) => pageErrors.push(`race: ${error.message}`));
  let surfaceRequests = 0;
  await racePage.route('**/api/surface', async (route) => {
    surfaceRequests += 1;
    if (surfaceRequests === 1) {
      await new Promise((resolve) => setTimeout(resolve, 1800));
    }
    await route.continue();
  });
  await racePage.goto(`${baseUrl}/workspace?stage=explore`, { waitUntil: 'networkidle' });
  await racePage.waitForTimeout(500);
  await racePage.locator('.tl-role-item').filter({ hasText: '技术美术' }).first().click();
  await racePage.waitForTimeout(120);
  await racePage.locator('.tl-role-item').filter({ hasText: '游戏策划' }).first().click();
  await racePage.waitForTimeout(2600);
  const raceText = await racePage.locator('[data-testid="a2ui-surface"]').innerText();
  assert(raceText.includes('游戏策划'), 'newer surface wins after out-of-order responses');
  assert(!raceText.includes('技术美术'), 'stale surface response is discarded');
  note('out-of-order surface test', { surfaceRequests });
  await raceContext.close();

  // ------------------------------------------------------------ mobile
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mobilePage = await mobileContext.newPage();
  mobilePage.on('pageerror', (error) => pageErrors.push(`mobile: ${error.message}`));
  await mobilePage.goto(baseUrl, { waitUntil: 'networkidle' });
  await mobilePage.waitForTimeout(500);
  const mobileOverflow = await mobilePage.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  assert(mobileOverflow <= 1, 'mobile home has no horizontal overflow', { mobileOverflow });
  await shot(mobilePage, '09-mobile-home.png');
  await mobilePage.getByLabel('描述你的职业任务').fill('比较技术美术和游戏策划');
  await mobilePage.getByRole('button', { name: '开始', exact: true }).click();
  await mobilePage.waitForSelector('.tl-intent-preview');
  await mobilePage.locator('.tl-intent-preview').getByRole('button', { name: '开始' }).click();
  await mobilePage.waitForTimeout(1600);
  const mobileWorkspaceOverflow = await mobilePage.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  assert(mobileWorkspaceOverflow <= 1, 'mobile workspace has no horizontal overflow', {
    mobileWorkspaceOverflow,
  });
  await shot(mobilePage, '10-mobile-workspace.png');
  await mobileContext.close();

  assert(pageErrors.length === 0, 'no page errors', { pageErrors });
  assert(consoleErrors.length === 0, 'no console errors', { consoleErrors });

  result = {
    ok: true,
    generatedAt: new Date().toISOString(),
    baseUrl,
    browser: browser.version(),
    screenshots,
    assertions,
    interactions,
    duplicateAction: duplicateResult,
    consoleErrors,
    pageErrors,
    finalWorkspace: await readWorkspace(page),
  };
} catch (error) {
  result = {
    ok: false,
    generatedAt: new Date().toISOString(),
    error: error instanceof Error ? `${error.message}\n${error.stack}` : String(error),
    screenshots,
    assertions,
    interactions,
    consoleErrors,
    pageErrors,
  };
} finally {
  if (browser) await browser.close();
}

await writeFile(path.join(evidenceDir, 'phase1-e2e.json'), JSON.stringify(result, null, 2));

if (!result.ok) {
  console.error('\nPHASE 1 E2E FAILED\n', result.error);
  process.exit(1);
}

console.log('\nPHASE 1 E2E PASSED');
console.log(JSON.stringify({ assertions: assertions.length, screenshots, duplicateAction: result.duplicateAction }, null, 2));
