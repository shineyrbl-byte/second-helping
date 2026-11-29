// Second Helping surplus kit: a shared format for "what food is left tonight", plus the checks every site needs.
// Plain ES module, no dependencies: any static site can import it unchanged. MIT.

export const KIT = 'second-helping/surplus-feed';
export const VERSION = 1;
export const DIETARY = ['vegetarian', 'vegan', 'halal', 'kosher', 'gluten-free', 'dairy-free', 'nut-free'];
// The 14 allergens food businesses must declare in the UK and EU.
export const ALLERGENS = ['celery', 'cereals-gluten', 'crustaceans', 'eggs', 'fish', 'lupin', 'milk', 'molluscs', 'mustard', 'tree-nuts', 'peanuts', 'sesame', 'soya', 'sulphites'];
export const STORAGE = ['ambient', 'chilled', 'frozen'];
/** What kind of food an item is, so a need for a meal is not filled with yoghurt pots. */
export const CATEGORIES = ['meal', 'bakery', 'produce', 'dairy', 'snack'];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** JSON Schema for a published feed (for other implementers; the runtime-free validator below is what sites run). */
export const FEED_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Second Helping surplus feed',
  type: 'object',
  required: ['kit', 'version', 'date', 'shop', 'items'],
  properties: {
    kit: { const: KIT }, version: { const: VERSION },
    date: { type: 'string', format: 'date', description: 'The day these items are available (shop local date).' },
    updated: { type: 'string', format: 'date-time' },
    shop: { type: 'object', required: ['id', 'name', 'lat', 'lon'], properties: {
      id: { type: 'string' }, name: { type: 'string' }, address: { type: 'string' }, lat: { type: 'number' }, lon: { type: 'number' },
      network: { type: 'string', description: 'Agent network URL of the shop' } } },
    items: { type: 'array', items: { type: 'object', required: ['id', 'name', 'portions', 'pickupFrom', 'pickupUntil'], properties: {
      id: { type: 'string' }, name: { type: 'string' }, portions: { type: 'integer', minimum: 0 },
      dietary: { type: 'array', items: { enum: DIETARY } }, allergens: { type: 'array', items: { enum: ALLERGENS } },
      pickupFrom: { type: 'string', description: 'HH:MM' }, pickupUntil: { type: 'string', description: 'HH:MM' },
      useBy: { type: 'string', format: 'date' }, storage: { enum: STORAGE }, category: { enum: CATEGORIES }, note: { type: 'string' } } } },
  },
};

/** Validate a feed. Returns {ok, errors[]} and never throws. */
export function validateFeed(feed) {
  const errors = [];
  const e = (m) => errors.push(m);
  if (!feed || typeof feed !== 'object') return { ok: false, errors: ['feed is not an object'] };
  if (feed.kit !== KIT) e(`kit must be "${KIT}"`);
  if (feed.version !== VERSION) e(`version must be ${VERSION}`);
  if (!DATE.test(feed.date ?? '')) e('date must be YYYY-MM-DD');
  const s = feed.shop ?? {};
  if (!s.id || !s.name) e('shop needs id and name');
  if (typeof s.lat !== 'number' || typeof s.lon !== 'number' || Math.abs(s.lat) > 90 || Math.abs(s.lon) > 180) e('shop needs valid lat/lon');
  if (!Array.isArray(feed.items)) { e('items must be an array'); return { ok: false, errors }; }
  const ids = new Set();
  feed.items.forEach((it, i) => {
    const at = `items[${i}]`;
    if (!it?.id) e(`${at}: id required`); else if (ids.has(it.id)) e(`${at}: duplicate id ${it.id}`); else ids.add(it.id);
    if (!it?.name) e(`${at}: name required`);
    if (!Number.isInteger(it?.portions) || it.portions < 0) e(`${at}: portions must be a whole number ≥ 0`);
    if (!HHMM.test(it?.pickupFrom ?? '') || !HHMM.test(it?.pickupUntil ?? '')) e(`${at}: pickupFrom/pickupUntil must be HH:MM`);
    else if (it.pickupFrom > it.pickupUntil) e(`${at}: pickupFrom is after pickupUntil`);
    for (const d of it?.dietary ?? []) if (!DIETARY.includes(d)) e(`${at}: unknown dietary tag "${d}"`);
    for (const a of it?.allergens ?? []) if (!ALLERGENS.includes(a)) e(`${at}: unknown allergen "${a}"`);
    if (it?.useBy && !DATE.test(it.useBy)) e(`${at}: useBy must be YYYY-MM-DD`);
    if (it?.storage && !STORAGE.includes(it.storage)) e(`${at}: storage must be one of ${STORAGE.join(', ')}`);
    if (it?.category && !CATEGORIES.includes(it.category)) e(`${at}: category must be one of ${CATEGORIES.join(', ')}`);
  });
  return { ok: errors.length === 0, errors };
}

/** Does one item fit a need? Returns {fits, reasons[]} with plain-language reasons either way. */
export function itemFits(item, need, feedDate) {
  const reasons = [];
  let fits = true;
  const no = (r) => { fits = false; reasons.push(r); };
  if (item.portions <= 0) no('none left');
  if (need.categories?.length && !need.categories.includes(item.category)) no(`${item.category ? `a ${item.category} item` : 'no category given'}, not ${need.categories.join(' or ')}`);
  for (const d of need.dietary ?? []) if (!(item.dietary ?? []).includes(d)) no(`not marked ${d}`);
  const bad = (item.allergens ?? []).filter((a) => (need.avoidAllergens ?? []).includes(a));
  if (bad.length) no(`contains ${bad.join(', ')}`);
  if (need.date && feedDate && need.date !== feedDate) no(`listed for ${feedDate}, not ${need.date}`);
  if (need.pickupBy && item.pickupFrom > need.pickupBy) no(`pickup starts ${item.pickupFrom}, after ${need.pickupBy}`);
  if (need.notBefore && item.pickupUntil < need.notBefore) no(`pickup ends ${item.pickupUntil}`);
  if (need.date && item.useBy && item.useBy < need.date) no(`use-by ${item.useBy} has passed`);
  if (fits) reasons.push(`${item.portions} portion${item.portions === 1 ? '' : 's'}, pickup ${item.pickupFrom}–${item.pickupUntil}`);
  return { fits, reasons };
}

export function km(a, b) {
  const R = 6371, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Check what agents reported against the shops' published feeds. Agents relay offers as text; code decides.
 * offers: [{shopId, itemId, portions}] → {verified: [...with item + shop], rejected: [{offer, reason}]}
 */
export function verifyOffers(offers, feeds) {
  const byShop = new Map(feeds.map((f) => [f.shop.id, f]));
  const verified = [], rejected = [];
  for (const o of offers) {
    const f = byShop.get(o.shopId);
    if (!f) { rejected.push({ offer: o, reason: `no published feed for shop "${o.shopId}"` }); continue; }
    const item = f.items.find((i) => i.id === o.itemId);
    if (!item) { rejected.push({ offer: o, reason: `${f.shop.name} lists no item "${o.itemId}"` }); continue; }
    const want = o.portions ?? item.portions;
    if (want > item.portions) { rejected.push({ offer: o, reason: `${f.shop.name} lists ${item.portions} of ${item.name}, not ${want}` }); continue; }
    verified.push({ shop: f.shop, item, portions: want, feedDate: f.date });
  }
  return { verified, rejected };
}

const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const toHHMM = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}`;

/**
 * Plan pickups for a need from verified candidates.
 * Greedy: take the shops that cover the most fitting portions first (fewest stops), then order the stops by
 * nearest-next from the start point, checking each pickup window at the estimated arrival time.
 * opts: {start:{lat,lon}, now:"HH:MM", speedKmh (default 12, cycling), stopMinutes (default 6)}
 */
export function planPickups(candidates, need, opts) {
  const speed = opts.speedKmh ?? 12, stopMin = opts.stopMinutes ?? 6;
  const fitting = [], excluded = [];
  for (const c of candidates) {
    const f = itemFits({ ...c.item, portions: c.portions }, need, c.feedDate);
    (f.fits ? fitting : excluded).push({ ...c, reasons: f.reasons });
  }
  // Group by shop, take shops in order of portions they can give (then distance) until the need is covered.
  const shops = new Map();
  for (const c of fitting) {
    const s = shops.get(c.shop.id) ?? { shop: c.shop, items: [], portions: 0 };
    s.items.push(c); s.portions += c.portions; shops.set(c.shop.id, s);
  }
  const ranked = [...shops.values()].sort((a, b) => b.portions - a.portions || km(opts.start, a.shop) - km(opts.start, b.shop));
  const chosen = []; let covered = 0;
  for (const s of ranked) { if (covered >= need.people) break; chosen.push(s); covered += s.portions; }
  // Order stops: nearest next, from the start.
  const stops = []; let here = opts.start, t = toMin(opts.now), left = [...chosen];
  while (left.length) {
    left.sort((a, b) => km(here, a.shop) - km(here, b.shop));
    const s = left.shift(), d = km(here, s.shop);
    t += (d / speed) * 60;
    const opens = Math.min(...s.items.map((i) => toMin(i.item.pickupFrom)));
    const closes = Math.min(...s.items.map((i) => toMin(i.item.pickupUntil)));
    const wait = Math.max(0, opens - t);
    const arrive = t + wait;
    const late = arrive > closes;
    stops.push({ shop: s.shop, items: s.items.map((i) => ({ id: i.item.id, name: i.item.name, portions: i.portions })), portions: s.portions,
      km: Math.round(d * 10) / 10, eta: toHHMM(arrive), window: `${toHHMM(opens)}–${toHHMM(closes)}`, late, waitMin: Math.round(wait) });
    t = arrive + stopMin; here = s.shop;
  }
  const total = stops.reduce((n, s) => n + s.portions, 0);
  return {
    stops, portions: total, people: need.people, shortfall: Math.max(0, need.people - total),
    finish: toHHMM(t), late: stops.some((s) => s.late), excluded: excluded.map((c) => ({ shop: c.shop.name, item: c.item.name, why: c.reasons })),
  };
}
