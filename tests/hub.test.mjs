import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFeeds, buildPlan, checkNeed } from '../hub/js/plan.js';
import { buildFeed } from '../shop/js/feed.js';
import { SHOP as bakery } from '../shops/crumb_and_kettle.js';
import { SHOP as cafe } from '../shops/lantern_cafe.js';
import { SHOP as grocer } from '../shops/harbour_grocer.js';

const DATE = '2026-12-01';
const shops = [bakery, cafe, grocer].map((s, i) => ({ id: s.id, name: s.name, base: `http://localhost:808${i + 1}/` }));
const feeds = Object.fromEntries([bakery, cafe, grocer].map((s, i) => [`http://localhost:808${i + 1}/surplus-feed.json`, buildFeed(s, DATE)]));
const fakeFetch = async (url) => {
  if (url.includes('8083')) throw new TypeError('offline');
  return { ok: true, status: 200, json: async () => feeds[url] };
};
const start = { lat: 50.1551, lon: -5.0745 };

test('readFeeds validates feeds and reports unreachable shops', async () => {
  const r = await readFeeds(shops, fakeFetch);
  assert.deepEqual(r.map((x) => x.ok), [true, true, false]);
  assert.equal(r[2].error, 'feed unreachable');
  const wrong = await readFeeds([{ ...shops[0], id: 'other' }], fakeFetch);
  assert.match(wrong[0].error, /expected "other"/);
});

test('no-AI plan: halal dinner for 30 from every feed, with exclusions explained', async () => {
  const r = await readFeeds(shops, async (u) => ({ ok: true, status: 200, json: async () => feeds[u] }));
  const plan = buildPlan(r, [], { people: 30, dietary: ['halal'], avoidAllergens: [], pickupBy: '20:00', date: DATE }, { start, now: '18:00', speedKmh: 12 });
  assert.equal(plan.shortfall, 0);
  assert.equal(plan.source, 'all published feeds');
  assert.ok(plan.excluded.some((e) => e.item.startsWith('Cornish pasties')));
});

test('agent offers are verified: an invented item and an inflated count are rejected, the rest planned', async () => {
  const r = await readFeeds(shops, fakeFetch);
  const plan = buildPlan(r, [
    { shopId: 'lantern_cafe', itemId: 'lentil-soup', portions: 16 },
    { shopId: 'lantern_cafe', itemId: 'beef-burgers', portions: 10 },
    { shopId: 'crumb_and_kettle', itemId: 'vegetable-pasties', portions: 99 },
  ], { people: 10, date: DATE }, { start, now: '18:00' });
  assert.equal(plan.verifiedOffers, 1);
  assert.deepEqual(plan.rejected.map((x) => x.itemId), ['beef-burgers', 'vegetable-pasties']);
  assert.equal(plan.unreadable[0].shop, 'Harbour Corner Grocer');
  assert.equal(plan.source, 'agent offers, verified against feeds');
});

test('checkNeed refuses nonsense', () => {
  assert.equal(checkNeed({ people: 0 }).ok, false);
  assert.equal(checkNeed({ people: 12, pickupBy: '8pm' }).field, 'pickupBy');
  assert.equal(checkNeed({ people: 12, pickupBy: '20:00' }).ok, true);
});

test('dinner for 30 (meals, halal) comes from the café and the bakery, not the grocer', async () => {
  const r = await readFeeds(shops, async (u) => ({ ok: true, status: 200, json: async () => feeds[u] }));
  const plan = buildPlan(r, [], { people: 30, categories: ['meal'], dietary: ['halal'], pickupBy: '20:00', date: DATE }, { start, now: '18:00', speedKmh: 12 });
  assert.equal(plan.shortfall, 0);
  assert.ok(plan.stops.every((s) => s.shop.id !== 'harbour_grocer'), plan.stops.map((s) => s.shop.id).join());
  assert.ok(plan.excluded.some((e) => e.item === 'Mixed vegetable boxes' && e.why.some((w) => w.includes('produce'))));
});

test('feed is the source of truth: low counts corrected, shortfall topped up from feeds', async () => {
  const r = await readFeeds(shops, async (u) => ({ ok: true, status: 200, json: async () => feeds[u] }));
  const need = { people: 30, categories: ['meal'], dietary: ['halal'], pickupBy: '20:00', date: DATE };
  // What happened live: the assistants relayed only 14 pasties and 7 of 16 soups.
  const plan = buildPlan(r, [{ shopId: 'crumb_and_kettle', itemId: 'vegetable-pasties', portions: 14 }, { shopId: 'lantern_cafe', itemId: 'lentil-soup', portions: 7 }], need, { start, now: '18:00', speedKmh: 12 });
  assert.deepEqual(plan.corrected.map((c) => [c.item, c.said, c.feed]), [['Red lentil soup (litre tubs)', 7, 16]]);
  assert.equal(plan.shortfall, 0);
  assert.equal(plan.source, 'agent offers, verified against feeds');
  const thin = buildPlan(r, [{ shopId: 'crumb_and_kettle', itemId: 'vegetable-pasties' }], need, { start, now: '18:00', speedKmh: 12 });
  assert.equal(thin.shortfall, 0, 'topped up');
  assert.ok(thin.toppedUp.length > 0 && thin.source.includes('topped up'));
});
