// Records the no-AI scenes of the demo from the live sites (video/raw/*.webm).
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const P = JSON.parse(readFileSync(join(ROOT, 'sites.config.json'), 'utf8')).prod;
const RAW = join(ROOT, 'video', 'raw'); mkdirSync(RAW, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// CDP screencast -> timestamped JPEG frames -> constant 30 fps MP4 (ffmpeg concat with durations).
async function scene(name, fn) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const dir = join(RAW, name); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    const file = join(dir, `${String(frames.length).padStart(5, '0')}.jpg`);
    writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ file, t: f.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
  await fn(page);
  await sleep(300);
  await cdp.send('Page.stopScreencast');
  const end = Date.now() / 1000;
  const list = frames.map((f, i) => `file '${f.file}'\nduration ${((frames[i + 1]?.t ?? end) - f.t).toFixed(4)}`).join('\n') + `\nfile '${frames.at(-1).file}'\n`;
  writeFileSync(join(dir, 'list.txt'), list);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list.txt'), '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=white,fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '18', join(RAW, `${name}.mp4`)]);
  await ctx.close();
  console.log('recorded', name, frames.length, 'frames');
}
const smooth = async (page, to, ms) => page.evaluate(async ([to, ms]) => {
  const from = scrollY, t0 = performance.now();
  await new Promise((res) => { const step = (t) => { const k = Math.min(1, (t - t0) / ms); const e = k < .5 ? 2*k*k : 1 - (-2*k+2)**2/2; scrollTo(0, from + (to - from) * e); k < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
}, [to, ms]);
const yOf = (page, sel) => page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top + scrollY - 70, sel);

await scene('s1-hub', async (page) => {
  await page.goto(P.hub + '/?clock=17:45', { waitUntil: 'networkidle' }); await sleep(3500);
  await smooth(page, await yOf(page, '#need-h'), 2500); await sleep(3000);
});
await scene('s2-bakery', async (page) => {
  await page.goto(P.crumb_and_kettle, { waitUntil: 'networkidle' }); await sleep(2500);
  await smooth(page, await yOf(page, '#tonight'), 2500); await sleep(4500);
  await smooth(page, (await yOf(page, '#tonight')) + 380, 2000); await sleep(2000);
});
await scene('s4-feeds-plan', async (page) => {
  await page.goto(P.hub + '/?clock=17:45', { waitUntil: 'networkidle' }); await sleep(800);
  await page.evaluate(() => scrollTo(0, document.querySelector('#need-h').getBoundingClientRect().top + scrollY - 70)); await sleep(1500);
  const btn = page.locator('#need button[type=submit], #need button').last();
  await smooth(page, (await btn.evaluate((e) => e.getBoundingClientRect().top + scrollY)) - 500, 1500); await sleep(800);
  await btn.hover(); await sleep(600); await btn.click();
  await page.waitForFunction(() => /portions for/.test(document.querySelector('#plan')?.textContent ?? '')); await sleep(700);
  await smooth(page, await yOf(page, '#plan-h'), 2000); await sleep(5000);
  await smooth(page, await yOf(page, '#shops-h'), 2000); await sleep(3500);
});
await b.close();
