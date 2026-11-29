import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateFeed, itemFits, verifyOffers, planPickups, km, KIT } from '../kit/surplus.js';

const feed = (id, lat, lon, items, date = '2026-12-01') => ({ kit: KIT, version: 1, date, shop: { id, name: id.toUpperCase(), lat, lon }, items });
const bakery = feed('bakery', 51.5, -0.1, [
  { id: 'veg-pasties', name: 'Vegetable pasties', portions: 12, dietary: ['vegetarian', 'halal'], allergens: ['cereals-gluten', 'milk'], pickupFrom: '18:30', pickupUntil: '20:00' },
  { id: 'sourdough', name: 'Sourdough loaves', portions: 8, dietary: ['vegan', 'halal'], allergens: ['cereals-gluten'], pickupFrom: '18:00', pickupUntil: '19:30' },
]);
const cafe = feed('cafe', 51.505, -0.11, [
  { id: 'lentil-soup', name: 'Red lentil soup', portions: 15, dietary: ['vegan', 'halal', 'gluten-free'], allergens: ['celery'], pickupFrom: '19:00', pickupUntil: '20:30' },
  { id: 'ham-sandwiches', name: 'Ham sandwiches', portions: 10, dietary: [], allergens: ['cereals-gluten', 'mustard'], pickupFrom: '17:30', pickupUntil: '19:00' },
]);
const grocer = feed('grocer', 51.52, -0.09, [
  { id: 'veg-box', name: 'Mixed veg boxes', portions: 20, dietary: ['vegan', 'halal', 'gluten-free'], allergens: [], pickupFrom: '19:30', pickupUntil: '21:00' },
]);

test('validateFeed accepts a good feed and lists every problem in a bad one', () => {
  assert.deepEqual(validateFeed(bakery), { ok: true, errors: [] });
  const bad = { kit: 'x', version: 2, date: '1 Dec', shop: { id: 'a' }, items: [{ id: 'p', name: 'P', portions: -1, pickupFrom: '20:00', pickupUntil: '19:00', allergens: ['gluten'] }, { id: 'p', name: 'Q', portions: 1, pickupFrom: '7pm', pickupUntil: '20:00' }] };
  const r = validateFeed(bad);
  assert.equal(r.ok, false);
  for (const m of ['kit must', 'version must', 'date must', 'shop needs id and name', 'lat/lon', 'portions must', 'after pickupUntil', 'unknown allergen', 'duplicate id', 'must be HH:MM']) assert.ok(r.errors.some((e) => e.includes(m)), m);
});

test('itemFits explains dietary, allergen and time mismatches', () => {
  const need = { people: 10, dietary: ['halal'], avoidAllergens: ['milk'], pickupBy: '19:00', date: '2026-12-01' };
  const p = itemFits(bakery.items[0], need, bakery.date);
  assert.equal(p.fits, false); assert.ok(p.reasons.includes('contains milk'));
  assert.equal(itemFits(bakery.items[1], need, bakery.date).fits, true);
  const ham = itemFits(cafe.items[1], need, cafe.date);
  assert.ok(ham.reasons.includes('not marked halal'));
  assert.ok(itemFits(grocer.items[0], need, grocer.date).reasons.some((r) => r.includes('after 19:00')));
  assert.ok(itemFits(bakery.items[1], { ...need, date: '2026-12-02' }, bakery.date).reasons.some((r) => r.includes('listed for 2026-12-01')));
});

test('verifyOffers rejects invented items, unknown shops and inflated portions', () => {
  const r = verifyOffers([
    { shopId: 'bakery', itemId: 'sourdough', portions: 8 },
    { shopId: 'bakery', itemId: 'croissants', portions: 5 },
    { shopId: 'cafe', itemId: 'lentil-soup', portions: 40 },
    { shopId: 'moon', itemId: 'cheese', portions: 1 },
  ], [bakery, cafe]);
  assert.equal(r.verified.length, 1);
  assert.deepEqual(r.rejected.map((x) => x.reason), ['BAKERY lists no item "croissants"', 'CAFE lists 15 of Red lentil soup, not 40', 'no published feed for shop "moon"']);
});

test('planPickups covers the need with the fewest stops, orders by distance and checks windows', () => {
  const all = verifyOffers([...bakery.items, ...cafe.items].map((i, k) => ({ shopId: k < 2 ? 'bakery' : 'cafe', itemId: i.id })).concat([{ shopId: 'grocer', itemId: 'veg-box' }]), [bakery, cafe, grocer]).verified;
  const need = { people: 30, dietary: ['halal'], avoidAllergens: [], pickupBy: '20:00', date: '2026-12-01' };
  const plan = planPickups(all, need, { start: { lat: 51.5, lon: -0.1 }, now: '18:20' });
  assert.equal(plan.shortfall, 0);
  assert.ok(plan.stops.length <= 2, `stops: ${plan.stops.map((s) => s.shop.id)}`);
  assert.ok(plan.excluded.some((e) => e.item === 'Ham sandwiches'));
  assert.ok(plan.stops.every((s) => /^\d\d:\d\d$/.test(s.eta)));
  const tooMany = planPickups(all, { ...need, people: 500 }, { start: { lat: 51.5, lon: -0.1 }, now: '18:20' });
  assert.equal(tooMany.shortfall, 500 - tooMany.portions);
});

test('a stop whose window closes before arrival is flagged late', () => {
  const c = verifyOffers([{ shopId: 'cafe', itemId: 'ham-sandwiches' }], [cafe]).verified;
  const plan = planPickups(c, { people: 5 }, { start: { lat: 51.6, lon: -0.3 }, now: '18:50' });
  assert.equal(plan.stops[0].late, true);
});

test('haversine', () => { assert.ok(Math.abs(km({ lat: 51.5, lon: -0.1 }, { lat: 51.6, lon: -0.1 }) - 11.12) < 0.05); });

test('categories: a meal need skips produce and dairy, with the reason', async () => {
  const { itemFits, validateFeed } = await import('../kit/surplus.js');
  const item = { id: 'y', name: 'Yoghurt', portions: 5, category: 'dairy', pickupFrom: '18:00', pickupUntil: '19:00' };
  const r = itemFits(item, { people: 5, categories: ['meal'] }, '2026-12-01');
  assert.equal(r.fits, false); assert.match(r.reasons[0], /a dairy item, not meal/);
  assert.equal(itemFits({ ...item, category: 'meal' }, { categories: ['meal', 'bakery'] }).fits, true);
  assert.ok(validateFeed({ kit: KIT, version: 1, date: '2026-12-01', shop: { id: 'a', name: 'A', lat: 1, lon: 1 }, items: [{ ...item, category: 'cake' }] }).errors.some((e) => e.includes('category must be')));
});
