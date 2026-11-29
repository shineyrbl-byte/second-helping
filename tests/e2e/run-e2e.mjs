// End-to-end test: the four real sites, the real browser runtime, headless Chrome, and a scripted model.
//   npm run e2e      (needs Google Chrome installed; no AI key, no network)
// Writes tests/e2e/last-run.json and exits non-zero if any check fails.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startSites, LOCAL, ROOT } from '../../scripts/serve.mjs';
import { MockRouter, ASK } from './mock-router.mjs';

const KEY = 'sk-test-not-a-real-key';
const ROUTER_PORT = 8099;
const COLLECTOR = 'Ada Testcollector', ORG = 'E2E Pantry';
const HUB = LOCAL.hub;
const SHOPS = { crumb_and_kettle: LOCAL.crumb_and_kettle, lantern_cafe: LOCAL.lantern_cafe, harbour_grocer: LOCAL.harbour_grocer };
const LABEL = { crumb_and_kettle: 'Crumb & Kettle Bakery', lantern_cafe: 'Lantern Café', harbour_grocer: 'Harbour Corner Grocer' };

const results = [];
// SHOTS=1 saves element screenshots of the real UI (consent card, shop window, holds) to docs/screenshots/.
const SHOTS = process.env.SHOTS ? join(ROOT, 'docs', 'screenshots') : null;
const shot = async (loc, name) => { if (SHOTS) { (await import('node:fs')).mkdirSync(SHOTS, { recursive: true }); await loc.screenshot({ path: join(SHOTS, `${name}.png`) }).catch((e) => console.log('shot failed', name, e.message)); } };
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: Boolean(ok), detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${id} ${name}${detail ? ` · ${detail}` : ''}`); };

execFileSync('node', [join(ROOT, 'scripts', 'build-sites.mjs'), '--env', 'local'], { stdio: 'ignore' });
const sites = await startSites({ quiet: true });
const router = new MockRouter(KEY);
await router.listen(ROUTER_PORT);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
// The visitor's saved setup, on the coordinator's origin only: a fake key for the scripted router.
await context.addInitScript(({ hub, key, router }) => {
  if (location.origin !== hub) return;
  const now = new Date().toISOString();
  localStorage.setItem('nsweb-byok-profiles-v1', JSON.stringify({ version: 1, selectedId: 'e2e', updatedAt: now,
    profiles: [{ id: 'e2e', name: 'Scripted router', key, model: 'gpt-4.1-mini', router, updatedAt: now }] }));
}, { hub: HUB, key: KEY, router: `http://127.0.0.1:${ROUTER_PORT}/v1` });

const page = await context.newPage();
await page.setViewportSize({ width: 1100, height: 900 });
const consoleErrors = [];
page.on('pageerror', (e) => consoleErrors.push(String(e.message)));
const siteLog = (id, since = 0) => sites.log.filter((r) => r.site === id && r.time >= since);
const lastBot = () => page.evaluate(() => [...document.querySelectorAll('#ns-msgs .ns-msg.bot')].map((m) => m.innerText).pop() ?? '');

/** Send a chat message, then handle consent cards and shop windows until the scripted final answer appears. */
async function turn(message, { onCard = () => 'Allow', onWindow = null, finalMarker }) {
  const cards = [], windows = [];
  const before = await page.locator('#ns-msgs .ns-msg.bot').count();
  await page.locator('#ns-input').fill(message);
  await page.locator('#ns-send').click();
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    const card = page.locator('#ns-msgs .ns-consent:not(.ns-action-window)').filter({ has: page.getByRole('button', { name: 'Allow', exact: true }) }).last();
    if (await card.count() && await card.getByRole('button', { name: 'Allow', exact: true }).isVisible().catch(() => false)) {
      const textNow = await card.innerText();
      const shop = Object.keys(LABEL).find((s) => textNow.includes(LABEL[s]));
      const requestsBefore = shop ? siteLog(shop).length : -1;
      if (shop === 'lantern_cafe' && !cards.some((c) => c.shop)) await shot(card, 'consent-card');
      const choice = onCard(shop, textNow);
      cards.push({ shop, text: textNow, requestsBeforeAnswer: requestsBefore, choice, at: Date.now() });
      await card.getByRole('button', { name: choice, exact: true }).click();
      continue;
    }
    const openBtn = page.locator('#ns-msgs .ns-action-window button').filter({ hasText: /^Open / }).last();
    if (onWindow && await openBtn.count() && await openBtn.isVisible().catch(() => false) && await openBtn.isEnabled().catch(() => false)) {
      const [popup] = await Promise.all([context.waitForEvent('page', { timeout: 15000 }), openBtn.click()]);
      // window.open starts at about:blank, then the runtime sends it to the shop's bridge page.
      await popup.waitForURL((u) => u.protocol.startsWith('http'), { timeout: 15000 }).catch(() => {});
      await popup.waitForLoadState('domcontentloaded');
      windows.push({ url: popup.url() });
      await onWindow(popup);
      continue;
    }
    const n = await page.locator('#ns-msgs .ns-msg.bot').count();
    const txt = n > before ? await lastBot() : '';
    if (txt.includes(finalMarker)) return { cards, windows, final: txt };
    await page.waitForTimeout(300);
  }
  return { cards, windows, final: await lastBot(), timedOut: true };
}

try {
  await page.goto(HUB, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#assistant-status')?.textContent.includes('connected'), null, { timeout: 20000 });
  check('E0', 'coordinator boots with the visitor\'s saved setup (scripted router)', true);

  // ---- Turn 1: find food across three shops, plan, and catch an invented offer ----
  const t1start = Date.now();
  const t1 = await turn('Dinner for 30 tonight, halal, pickups by 20:00 from the Harbour Pantry, by bike.', { finalMarker: 'COORDINATOR_PLAN' });
  check('E1', 'one consent card per shop, naming the shop, its host and the request', t1.cards.length === 3 && t1.cards.every((c) => c.shop && c.text.includes(new URL(SHOPS[c.shop]).host) && c.text.includes(ASK.slice(0, 60))),
    t1.cards.map((c) => c.shop).join(', '));
  check('E2', 'nothing reached a shop before the visitor allowed it', t1.cards.every((c) => c.requestsBeforeAnswer === siteLog(c.shop, 0).filter((r) => r.time < c.at).length && siteLog(c.shop, t1start).filter((r) => r.time < c.at).length === 0),
    t1.cards.map((c) => `${c.shop}: ${siteLog(c.shop, t1start).filter((r) => r.time < c.at).length} before`).join(', '));
  const shopChats = router.records.filter((r) => r.role?.startsWith('shop:'));
  check('E3', "each shop's own network ran in this browser, offered only its shared reads/write", ['Crumb & Kettle Bakery', 'Lantern Café', 'Harbour Corner Grocer'].every((n) => shopChats.some((r) => r.role === `shop:${n}`))
    && shopChats.every((r) => !r.offered.includes('website_reserve_surplus') && r.offered.includes('website_list_surplus') && r.offered.includes('website_hold_for_collection')),
    [...new Set(shopChats.map((r) => `${r.role.slice(5)}: ${r.offered.join('/')}`))].join('; '));
  check('E4', "each shop's board was read on its own origin through its bridge", Object.keys(SHOPS).every((s) => siteLog(s, t1start).some((r) => r.path === '/bridge/bridge-actions.js')),
    Object.keys(SHOPS).map((s) => `${s}: ${siteLog(s, t1start).filter((r) => r.path.startsWith('/bridge/')).length} bridge files`).join(', '));
  const planText = await page.locator('#plan').innerText();
  const plan = JSON.parse(t1.final.replace(/^COORDINATOR_PLAN: /, '').split('\n')[0] || '{}');
  const p = plan.result ?? plan;
  check('E5', 'the invented offer (beef-burgers) was rejected by the feed check', (p.rejectedOffers ?? []).some((r) => r.itemId === 'beef-burgers') && planText.includes('rejected by the feed check'),
    (p.rejectedOffers ?? []).map((r) => r.reason).join('; '));
  check('E6', 'the plan covers 30 people with halal meals and is shown on the page', p.shortfall === 0 && p.portions >= 30 && /portions for 30 people/.test(planText), `${p.portions} portions, ${p.stops?.length} stops: ${(p.stops ?? []).map((s) => `${s.eta} ${s.shop}`).join(' → ')}`);

  // ---- Turn 2: hold at the bakery, confirmed in the bakery's own window ----
  router.watch([COLLECTOR, ORG]);
  const t2 = await turn('Hold 14 vegetable-pasties at crumb_and_kettle', {
    finalMarker: 'COORDINATOR_HOLD',
    onWindow: async (w) => {
      await w.setViewportSize({ width: 640, height: 820 }).catch(() => {});
      await w.getByLabel(/Name of the person collecting/).fill(COLLECTOR);
      await w.getByLabel(/Organisation/).fill(ORG);
      await shot(w.locator('body'), 'hold-window');
      await w.getByRole('button', { name: 'Hold it for collection' }).click();
      await w.waitForEvent('close', { timeout: 15000 }).catch(() => {});
    },
  });
  const code = t2.final.match(/SH-[A-Z2-9]{4}/)?.[0];
  check('E7', "the hold opened in the bakery's own window", t2.windows.length === 1 && t2.windows[0].url.startsWith(SHOPS.crumb_and_kettle), t2.windows[0]?.url ?? 'no window');
  await shot(page.locator('#plan-h').locator('..'), 'coordinator-plan-and-holds');
  check('E8', 'the coordinator got a hold code and recorded it on the page', Boolean(code) && (await page.locator('#holds').innerText()).includes(code), code ?? t2.final.slice(0, 200));
  check('E9', "the collector's name and organisation never reached any model request", router.records.every((r) => !(r.watchedSeen ?? []).length) && !t2.final.includes(COLLECTOR));
  const shopPage = await context.newPage();
  await shopPage.goto(SHOPS.crumb_and_kettle, { waitUntil: 'domcontentloaded' });
  const reservations = await shopPage.locator('#reservations').innerText();
  await shot(shopPage.locator('#tonight'), 'shop-board-with-partner-hold');
  check('E10', "the bakery's own page shows the hold, marked as made via a partner site", Boolean(code) && reservations.includes(code) && reservations.includes('via a partner site'), reservations.split('\n')[0]);
  await shopPage.close();

  // ---- Turn 3: cancel a hold in the café's window ----
  const holdsBefore = await page.locator('#holds').innerText();
  const t3 = await turn('Hold 5 lentil-soup at lantern_cafe', {
    finalMarker: 'COORDINATOR_HOLD',
    onWindow: async (w) => { await w.getByRole('button', { name: 'Cancel' }).click(); await w.waitForEvent('close', { timeout: 15000 }).catch(() => {}); },
  });
  check('E11', 'cancelling in the shop window holds nothing and says so', /cancel/i.test(t3.final) && !/SH-[A-Z2-9]{4}/.test(t3.final.split('| RECORD')[0]) && (await page.locator('#holds').innerText()) === holdsBefore, t3.final.slice(0, 160));

  // ---- Turn 4: decline a consent card ----
  const t4start = Date.now();
  const t4 = await turn('Hold 3 fruit-bags at harbour_grocer', { finalMarker: 'COORDINATOR_HOLD', onCard: () => 'Decline' });
  check('E12', 'declining a card sends nothing at all to that shop', t4.cards.length === 1 && t4.cards[0].choice === 'Decline' && siteLog('harbour_grocer', t4start).length === 0 && /declined/i.test(t4.final), `${siteLog('harbour_grocer', t4start).length} requests after decline`);

  // ---- The key ----
  const chats = router.records.filter((r) => r.kind === 'chat');
  check('E13', 'every model request went to the visitor\'s router with their key and model', chats.length > 0 && chats.every((r) => r.keyOk && r.model === 'gpt-4.1-mini'), `${chats.length} model requests`);
  const shopReqs = sites.log.filter((r) => r.site !== 'hub');
  check('E14', 'no site ever received the key (no Authorization header; no key cookie at any shop)', sites.log.every((r) => !r.authorization) && shopReqs.every((r) => !r.cookies.includes('nsweb_byok_profiles_v1')), `${sites.log.length} site requests checked`);
  check('E15', 'no page errors', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '));
} catch (e) {
  check('EX', 'run finished without an exception', false, String(e?.message ?? e).slice(0, 300));
} finally {
  writeFileSync(join(ROOT, 'tests', 'e2e', 'last-run.json'), JSON.stringify({ date: new Date().toISOString(), results,
    modelRequests: router.records.filter((r) => r.kind === 'chat').map(({ role, step, offered, shopRequest }) => ({ role, step, offered, shopRequest })) }, null, 1));
  await browser.close(); await router.close(); await sites.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exitCode = failed ? 1 : 0;
}
