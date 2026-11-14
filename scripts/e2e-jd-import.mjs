#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = process.cwd();
const appUrl = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const chromePath = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const dir = path.join(root, 'evidence/screenshots/china');
const assertions = [];
const screenshots = [];
const consoleErrors = [];
const pageErrors = [];
let extractCalls = 0;

function assert(condition, message, detail) {
  if (!condition) throw new Error(`Assertion failed: ${message}${detail ? ` — ${JSON.stringify(detail)}` : ''}`);
  assertions.push({ message, at: new Date().toISOString() });
  console.log(`✓ ${message}`);
}

async function shot(page, name) {
  await page.evaluate(() => document.querySelector('.tl-toast button')?.click());
  await page.waitForTimeout(180);
  const file = path.join(dir, name);
  await page.screenshot({ path: file, fullPage: false });
  screenshots.push(path.relative(root, file));
  console.log(`✓ screenshot ${name}`);
}

const JD = `AI 产品经理
公司：深圳示例科技
工作地点：深圳
薪资：25k-40k·14薪
岗位职责：
- 负责 AI 产品规划与落地
- 与算法、设计和工程团队协作
任职要求：本科，3-5年经验，熟悉 Figma、SQL、大模型`;

await mkdir(dir, { recursive: true });
let browser;
let result;
try {
  browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    if (request.url().includes('/api/jd/extract')) extractCalls += 1;
  });

  await page.goto(`${appUrl}/workspace?stage=explore`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const tech = page.locator('.tl-explore-role-row').filter({ hasText: '技术美术' }).first();
  const game = page.locator('.tl-explore-role-row').filter({ hasText: '游戏策划' }).first();
  await tech.getByRole('button', { name: '比较', exact: true }).click();
  await game.getByRole('button', { name: '比较', exact: true }).click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: /开始比较/ }).click();
  await page.waitForTimeout(1000);

  await page.getByRole('button', { name: '数据来源', exact: true }).click();
  await page.waitForTimeout(300);
  const sourceText = await page.locator('.tl-source-card').innerText();
  assert(sourceText.includes('深圳市 2025 年人力资源市场工资价位'), 'source registry shows Shenzhen report');
  assert(sourceText.includes('中华人民共和国职业分类大典'), 'source registry shows national classification');
  assert(sourceText.includes('北京'), 'source registry keeps Beijing deferred');
  assert(sourceText.includes('代理，不是真实岗位薪资') || sourceText.includes('代理映射'), 'source registry labels target-role salary as proxy');
  await shot(page, '01-source-registry.png');
  await page.getByRole('button', { name: '关闭数据来源' }).click();
  await page.waitForTimeout(200);

  await page.locator('.tl-compare-actions').getByRole('button', { name: /导入 JD/ }).click();
  await page.waitForTimeout(250);
  await page.getByLabel('JD 原文').fill(JD);
  await page.getByLabel('来源', { exact: true }).fill('测试公司官网');
  await page.getByLabel('来源链接（可选）').fill('https://example.com/jobs/ai-pm');
  await page.getByRole('button', { name: '抽取字段' }).click();
  await page.waitForTimeout(500);
  assert((await page.getByLabel('岗位名称').inputValue()).includes('AI 产品经理'), 'JD extraction fills title');
  assert((await page.getByLabel('城市').inputValue()) === '深圳', 'JD extraction fills city');
  assert((await page.getByLabel('薪资原文').inputValue()) === '25k-40k·14薪', 'JD extraction keeps raw salary text');
  assert((await page.getByLabel('学历').inputValue()) === '本科', 'JD extraction fills education');
  assert((await page.locator('.tl-jd-card').innerText()).includes('不会生成薪资'), 'JD import states no score/salary generation boundary');
  await shot(page, '02-jd-review.png');

  await page.getByLabel('岗位名称').fill('AI 产品经理（已确认）');
  await page.getByLabel('映射到目录职业').selectOption('ai-product-manager');
  await page.getByRole('button', { name: '确认并保存' }).click();
  await page.waitForTimeout(400);
  assert((await page.locator('.tl-compare-actions').innerText()).includes('导入 JD（1）'), 'saved JD is counted in Compare');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('tessera.career-lab.jds.v1') || '[]'));
  assert(stored.length === 1, 'one JD persisted', stored.length);
  assert(stored[0].fields.title === 'AI 产品经理（已确认）', 'user correction is persisted');
  assert(stored[0].fields.salaryText === '25k-40k·14薪', 'raw salary text persisted');
  assert(stored[0].mappedRoleId === 'ai-product-manager', 'user mapping persisted');
  assert(!('score' in stored[0]) && !('salaryEstimate' in stored[0]), 'JD record has no generated scores');

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  assert((await page.locator('.tl-compare-actions').innerText()).includes('导入 JD（1）'), 'JD count survives reload');
  await page.locator('.tl-compare-actions').getByRole('button', { name: /导入 JD/ }).click();
  await page.waitForTimeout(300);
  const savedText = await page.locator('.tl-jd-saved').innerText();
  assert(savedText.includes('AI 产品经理（已确认）'), 'saved JD appears after reload');
  await shot(page, '03-jd-saved.png');
  await page.getByRole('button', { name: '关闭 JD 导入' }).click();

  assert(extractCalls === 1, 'one extraction call, no hidden Agent call', { extractCalls });
  assert(pageErrors.length === 0, 'no page errors', pageErrors);
  assert(consoleErrors.length === 0, 'no console errors', consoleErrors);

  result = { ok: true, generatedAt: new Date().toISOString(), assertions, screenshots, extractCalls, consoleErrors, pageErrors, stored };
} catch (error) {
  result = {
    ok: false,
    generatedAt: new Date().toISOString(),
    error: error instanceof Error ? `${error.message}\n${error.stack}` : String(error),
    assertions,
    screenshots,
    extractCalls,
    consoleErrors,
    pageErrors,
  };
} finally {
  if (browser) await browser.close();
}

await writeFile(path.join(root, 'evidence/jd-import-e2e.json'), JSON.stringify(result, null, 2));
if (!result.ok) {
  console.error('\nJD IMPORT E2E FAILED\n', result.error);
  process.exit(1);
}
console.log('\nJD IMPORT E2E PASSED');
console.log(JSON.stringify({ assertions: assertions.length, screenshots, extractCalls }, null, 2));
