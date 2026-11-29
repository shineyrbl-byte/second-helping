// Screenshots of the live sites for the README and Devpost gallery (docs/screenshots/live-*.png).
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const P = JSON.parse(readFileSync(join(ROOT, 'sites.config.json'), 'utf8')).prod;
const OUT = join(ROOT, 'docs', 'screenshots'); mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const page = await b.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 });
await page.goto(P.hub, { waitUntil: 'networkidle' });
await page.screenshot({ path: join(OUT, 'live-coordinator-top.png') });
await page.locator('#need').evaluate((f) => f.requestSubmit());
await page.waitForFunction(() => /portions for/.test(document.querySelector('#plan')?.textContent ?? ''), null, { timeout: 20000 });
await page.locator('#need-h').locator('..').screenshot({ path: join(OUT, 'live-coordinator-need.png') });
await page.locator('#plan-h').locator('..').screenshot({ path: join(OUT, 'live-coordinator-plan.png') });
await page.locator('#shops-h').locator('..').screenshot({ path: join(OUT, 'live-partner-shops.png') });
for (const id of ['crumb_and_kettle', 'lantern_cafe', 'harbour_grocer']) {
  await page.goto(P[id], { waitUntil: 'networkidle' });
  await page.screenshot({ path: join(OUT, `live-${id}.png`) });
}
await b.close();
console.log('ok');
