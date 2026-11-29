import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFeed } from '../shop/js/feed.js';
import { Reservations } from '../shop/js/reservations.js';
import { validateFeed } from '../kit/surplus.js';
import { today, clock, addDays } from '../kit/time.js';
import { SHOP as bakery } from '../shops/crumb_and_kettle.js';
import { SHOP as cafe } from '../shops/lantern_cafe.js';
import { SHOP as grocer } from '../shops/harbour_grocer.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('every demo shop builds a valid feed dated today, with use-by dates from offsets', () => {
  for (const s of [bakery, cafe, grocer]) {
    const f = buildFeed(s, '2026-12-01', `https://example.org/${s.network}`);
    assert.deepEqual(validateFeed(f), { ok: true, errors: [] }, s.id);
    assert.equal(f.date, '2026-12-01');
    assert.equal(f.shop.network, `https://example.org/${s.network}`);
  }
  assert.equal(buildFeed(cafe, '2026-12-31').items[0].useBy, '2027-01-02');
});

test('time helpers use the shop zone', () => {
  const t = new Date('2026-06-30T23:30:00Z'); // 00:30 next day in London (BST)
  assert.equal(today('Europe/London', t), '2026-07-01');
  assert.equal(clock('Europe/London', t), '00:30');
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
});

test('reservations: refuse unknown items, overbooking and missing names; count what is left', () => {
  const feed = buildFeed(bakery, '2026-12-01');
  const r = new Reservations(memory(), bakery.id, '2026-12-01');
  assert.match(r.problem(feed, { itemId: 'croissants', portions: 1 }), /no item/);
  assert.match(r.problem(feed, { itemId: 'vegetable-pasties', portions: 0 }), /at least 1/);
  assert.match(r.problem(feed, { itemId: 'vegetable-pasties', portions: 20 }), /Only 14/);
  assert.match(r.problem(feed, { itemId: 'vegetable-pasties', portions: 2, name: '  ' }), /name/);
  const ok = r.reserve(feed, { itemId: 'vegetable-pasties', portions: 10, name: 'Ana', organisation: 'Pantry' }, 'page');
  assert.equal(ok.ok, true); assert.match(ok.code, /^SH-[A-Z2-9]{4}$/); assert.equal(ok.left, 4);
  assert.match(r.problem(feed, { itemId: 'vegetable-pasties', portions: 5 }), /Only 4/);
  r.reserve(feed, { itemId: 'vegetable-pasties', portions: 4, name: 'Ben' }, 'partner');
  assert.match(r.problem(feed, { itemId: 'vegetable-pasties', portions: 1 }), /fully reserved/);
  assert.equal(new Reservations(r.storage, bakery.id, '2026-12-02').all().length, 0, 'yesterday’s reservations do not count today');
});
