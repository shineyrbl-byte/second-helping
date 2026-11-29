// The Second Helping coordinator page: the need, the partner shops' live feeds, the pickup plan and the holds.
// One page object (App.page) serves the page's own form and buttons and the assistant's actions.
import { HUB } from './hub-data.js';
import { SHOPS } from './site-config.js';
import { readFeeds, buildPlan, checkNeed } from './plan.js';
import { DIETARY, ALLERGENS, CATEGORIES } from '../kit/surplus.js';
import { today, clock, longDate, ZONE } from '../kit/time.js';

// Demo clock: ?clock=HH:MM pins the coordinator's "now" (for demos outside the shops' evening hours). Shown on the page.
const DEMO_CLOCK = (() => { try { const c = new URLSearchParams(globalThis.location?.search ?? '').get('clock'); return /^([01]\d|2[0-3]):[0-5]\d$/.test(c ?? '') ? c : null; } catch { return null; } })();
const nowClock = () => DEMO_CLOCK ?? clock();

const LABEL = (s) => s.replace(/-/g, ' ');

export class HubPage {
  constructor(doc, fetchFn = (...a) => fetch(...a)) {
    this.doc = doc; this.fetch = fetchFn;
    this.need = { people: 30, categories: ['meal'], dietary: ['halal'], avoidAllergens: [], pickupBy: '20:00', start: HUB.starts[0].id, transport: 'cycle' };
    this.feeds = []; this.plan = null; this.holds = []; this.version = 0;
  }

  shopIds() { return SHOPS.map((s) => s.id); }

  getState() {
    return {
      today: today(), todayLong: longDate(), timeNow: nowClock(), demoClock: DEMO_CLOCK, timeZone: ZONE,
      need: { ...this.need, startName: this.startPoint().name },
      partnerShops: SHOPS.map((s) => { const f = this.feeds.find((x) => x.shop.id === s.id); return { id: s.id, name: s.name, network: s.network, site: s.base, feed: f ? (f.ok ? `ok, ${f.feed.items.length} items for ${f.feed.date}` : f.error) : 'not read yet' }; }),
      plan: this.plan ? this.summarise(this.plan) : null,
      holds: this.holds, version: this.version,
      options: { categories: CATEGORIES, dietary: DIETARY, allergens: ALLERGENS, starts: HUB.starts.map((s) => ({ id: s.id, name: s.name })), transport: Object.keys(HUB.transport) },
      note: 'Demo in the fictional town of Marrow Point. Holds are made on each shop\'s own site; nothing is really collected.',
    };
  }

  startPoint() { return HUB.starts.find((s) => s.id === this.need.start) ?? HUB.starts[0]; }

  /** Change the need (the form shows it). Returns the new need, or ok false with a reason. */
  setNeed(args) {
    const next = { ...this.need, ...Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined)) };
    const c = checkNeed(next);
    if (!c.ok) return c;
    if (!HUB.starts.some((s) => s.id === next.start)) return { ok: false, reason: 'Unknown start point.', field: 'start' };
    this.need = next; this.version++; this.render();
    return { ok: true, need: this.getState().need, version: this.version };
  }

  async refreshFeeds() {
    this.feeds = await readFeeds(SHOPS, this.fetch);
    this.renderShops();
    return this.feeds;
  }

  /**
   * Plan pickups. offers (optional) are items the shops' assistants named, as {shopId, itemId, portions};
   * each is checked against that shop's published feed before it is used. With no offers, plans from all feeds.
   */
  async planPickups({ offers = [] } = {}) {
    await this.refreshFeeds();
    const s = this.startPoint();
    this.plan = buildPlan(this.feeds, offers, { ...this.need, date: today() }, { start: s, now: nowClock(), speedKmh: HUB.transport[this.need.transport] ?? 12 });
    this.version++; this.render();
    return { ok: true, ...this.summarise(this.plan), version: this.version };
  }

  summarise(p) {
    return {
      source: p.source, people: p.people, portions: p.portions, shortfall: p.shortfall, finish: p.finish, anyStopLate: p.late,
      stops: p.stops.map((st) => ({ shopId: st.shop.id, shop: st.shop.name, address: st.shop.address, km: st.km, eta: st.eta, window: st.window, late: st.late, items: st.items })),
      rejectedOffers: p.rejected, correctedToFeed: p.corrected, toppedUpFromFeeds: p.toppedUp, unreadableFeeds: p.unreadable, excludedCount: p.excluded.length,
      excludedExamples: p.excluded.slice(0, 6),
    };
  }

  /** Note a hold a shop made (its code comes from the shop's own window). */
  recordHold(args) {
    const shop = SHOPS.find((s) => s.id === args.shopId);
    if (!shop) return { ok: false, reason: 'Unknown shop.', field: 'shopId' };
    if (!/^SH-[A-Z2-9]{4}$/.test(args.code ?? '')) return { ok: false, reason: 'A hold code looks like SH-AB12, from the shop\'s window.', field: 'code' };
    if (this.holds.some((h) => h.code === args.code)) return { ok: false, reason: `Hold ${args.code} is already recorded.` };
    this.holds.push({ code: args.code, shopId: shop.id, shop: shop.name, item: args.item ?? '', portions: args.portions ?? null, pickup: args.pickup ?? '' });
    this.version++; this.render();
    return { ok: true, holds: this.holds, version: this.version };
  }

  // ---------- rendering ----------
  render() { if (!this.doc) return; this.renderNeed(); this.renderShops(); this.renderPlan(); this.renderHolds(); }

  renderNeed() {
    const f = this.doc.querySelector('#need'); if (!f) return;
    f.elements.people.value = this.need.people;
    f.elements.pickupBy.value = this.need.pickupBy ?? '';
    f.elements.start.value = this.need.start;
    f.elements.transport.value = this.need.transport;
    for (const c of f.querySelectorAll('input[name="categories"]')) c.checked = (this.need.categories ?? []).includes(c.value);
    for (const c of f.querySelectorAll('input[name="dietary"]')) c.checked = this.need.dietary.includes(c.value);
    for (const c of f.querySelectorAll('input[name="avoidAllergens"]')) c.checked = this.need.avoidAllergens.includes(c.value);
    const d = this.doc.querySelector('#today'); if (d) d.textContent = DEMO_CLOCK ? `${longDate()}, ${DEMO_CLOCK} Marrow Point time (demo clock)` : `${longDate()}, ${clock()} Marrow Point time`;
  }

  renderShops() {
    const ul = this.doc?.querySelector('#shops'); if (!ul) return;
    ul.replaceChildren(...SHOPS.map((s) => {
      const f = this.feeds.find((x) => x.shop.id === s.id);
      const li = this.el('li', 'shop');
      const a = this.el('a', '', s.name); a.href = s.base; a.target = '_blank'; a.rel = 'noopener';
      const status = this.el('span', `feed ${f ? (f.ok ? 'ok' : 'bad') : ''}`, f ? (f.ok ? `${f.feed.items.reduce((n, i) => n + i.portions, 0)} portions listed` : f.error) : 'checking…');
      const net = this.el('code', 'net', s.network);
      li.append(a, status, net);
      return li;
    }));
  }

  renderPlan() {
    const box = this.doc?.querySelector('#plan'); if (!box) return;
    if (!this.plan) { box.replaceChildren(this.el('p', 'muted', 'No plan yet. Ask the assistant, or use "Plan from all shop feeds".')); return; }
    const p = this.plan;
    const head = this.el('p', `summary ${p.shortfall ? 'short' : 'covered'}`, p.shortfall
      ? `${p.portions} of ${p.people} portions found: short by ${p.shortfall}.`
      : `${p.portions} portions for ${p.people} people, ${p.stops.length} stop${p.stops.length === 1 ? '' : 's'}, back by about ${p.finish}.`);
    const src = this.el('p', 'muted', `From ${p.source}.${p.rejected.length ? ` ${p.rejected.length} offer(s) rejected by the feed check.` : ''}${p.corrected?.length ? ` ${p.corrected.length} portion count(s) corrected to the feed.` : ''}${p.toppedUp?.length ? ` Topped up with ${p.toppedUp.length} item(s) no assistant named.` : ''}${p.unreadable.length ? ` Unreadable: ${p.unreadable.map((u) => u.shop).join(', ')}.` : ''}`);
    const ol = this.el('ol', 'stops');
    for (const st of p.stops) {
      const li = this.el('li', st.late ? 'late' : '');
      li.append(this.el('strong', '', `${st.eta} · ${st.shop.name}`), this.el('span', 'muted', ` · ${st.km} km · pickup ${st.window}${st.late ? ' · arrives after pickup closes' : st.waitMin ? ` · wait ${st.waitMin} min` : ''}`));
      const items = this.el('ul', '');
      for (const it of st.items) items.append(this.el('li', '', `${it.portions} × ${it.name}`));
      li.append(items); ol.append(li);
    }
    const parts = [head, src, ol];
    if (p.rejected.length) { const rj = this.el('details', 'rejected'); rj.append(this.el('summary', '', 'Rejected by the feed check'), ...p.rejected.map((r) => this.el('p', '', r.reason))); parts.push(rj); }
    if (p.excluded.length) { const ex = this.el('details', ''); ex.append(this.el('summary', '', `${p.excluded.length} item(s) did not fit`), ...p.excluded.map((e) => this.el('p', '', `${e.shop}: ${e.item}. ${e.why.join('; ')}`))); parts.push(ex); }
    box.replaceChildren(...parts);
  }

  renderHolds() {
    const ul = this.doc?.querySelector('#holds'); if (!ul) return;
    ul.replaceChildren(...(this.holds.length ? this.holds.map((h) => this.el('li', '', `${h.code} · ${h.shop}${h.portions ? ` · ${h.portions} × ${h.item}` : ''}${h.pickup ? ` · ${h.pickup}` : ''}`)) : [this.el('li', 'muted', 'No holds yet.')]));
  }

  el(tag, cls, text) { const e = this.doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  wire() {
    const f = this.doc.querySelector('#need');
    const opts = (name, list) => list.map((v) => `<label class="chk"><input type="checkbox" name="${name}" value="${v}"> ${LABEL(v)}</label>`).join('');
    this.doc.querySelector('#category-box').innerHTML = opts('categories', CATEGORIES);
    this.doc.querySelector('#dietary-box').innerHTML = opts('dietary', DIETARY);
    this.doc.querySelector('#allergen-box').innerHTML = opts('avoidAllergens', ALLERGENS);
    f.elements.start.innerHTML = HUB.starts.map((s) => `<option value="${s.id}">${s.name}</option>`).join('');
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const r = this.setNeed(this.readForm());
      const st = this.doc.querySelector('#need-status');
      if (!r.ok) { st.textContent = r.reason; return; }
      st.textContent = 'Planning from all shop feeds…';
      await this.planPickups({});
      st.textContent = '';
    });
    this.render();
  }

  readForm() {
    const f = this.doc.querySelector('#need'), e = f.elements;
    return { people: Number(e.people.value), pickupBy: e.pickupBy.value || undefined, start: e.start.value, transport: e.transport.value,
      categories: [...f.querySelectorAll('input[name="categories"]:checked')].map((c) => c.value), dietary: [...f.querySelectorAll('input[name="dietary"]:checked')].map((c) => c.value), avoidAllergens: [...f.querySelectorAll('input[name="avoidAllergens"]:checked')].map((c) => c.value) };
  }
}

export const App = { page: null };

if (typeof document !== 'undefined') {
  App.page = new HubPage(document);
  App.page.wire();
  App.page.refreshFeeds();
}
