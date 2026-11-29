// The shop page: tonight's surplus board, a reserve form, and this browser's reservations.
// One page object (App.page) serves the page's own buttons and the assistant's actions, so both follow one set of rules.
import { SHOP } from './shop-data.js';
import { buildFeed } from './feed.js';
import { Reservations, MAX_PER_RESERVATION } from './reservations.js';
import { itemFits } from '../kit/surplus.js';
import { today, clock, longDate, ZONE } from '../kit/time.js';

const LABEL = (s) => s.replace(/-/g, ' ');

export class ShopPage {
  constructor(doc, storage) {
    this.doc = doc;
    this.storage = storage;
    this.version = 0;
    this.lastReceipt = null;
  }

  /** Today's feed, from the same code the published /surplus-feed.json uses. Worked out each time: the page may stay open past midnight. */
  feed() { return buildFeed(SHOP, today()); }
  book() { return new Reservations(this.storage, SHOP.id, today()); }
  itemIds() { return SHOP.surplus.map((s) => s.id); }

  /** Plain JSON state for the assistant. Leaves out other people's details. */
  getState() {
    const feed = this.feed(), book = this.book();
    return {
      shop: { name: SHOP.name, address: SHOP.address, phone: SHOP.phone, hours: SHOP.hours.map(([d, h]) => `${d}: ${h}`), about: SHOP.about },
      today: feed.date, todayLong: longDate(), timeNow: clock(), timeZone: ZONE,
      surplus: feed.items.map((i) => ({ ...i, left: book.left(i) })),
      menu: SHOP.menu.map(([name, price]) => ({ name, price })),
      reservationsMadeHere: book.all().map((r) => ({ code: r.code, item: r.item, portions: r.portions, pickup: `${r.pickupFrom}–${r.pickupUntil}` })),
      lastReceipt: this.lastReceipt, version: this.version,
      limits: { maxPortionsPerReservation: MAX_PER_RESERVATION },
      note: 'Demo shop in the fictional town of Marrow Point. Reservations are kept in this browser only; no food is really held.',
    };
  }

  /** Items that fit a need, each with the reasons it fits or not. Changes nothing. */
  listSurplus(need = {}) {
    const feed = this.feed(), book = this.book();
    const items = feed.items.map((i) => {
      const live = { ...i, portions: book.left(i) };
      const f = itemFits(live, { ...need, date: feed.date }, feed.date);
      return { id: i.id, name: i.name, left: live.portions, dietary: i.dietary, allergens: i.allergens, pickup: `${i.pickupFrom}–${i.pickupUntil}`, useBy: i.useBy, storage: i.storage, note: i.note, fits: f.fits, why: f.reasons };
    });
    return { date: feed.date, shop: SHOP.name, fitting: items.filter((i) => i.fits), notFitting: items.filter((i) => !i.fits).map((i) => ({ id: i.id, name: i.name, why: i.why })) };
  }

  /** Read-only check, used by the reserve form, the assistant's confirmation dialog and reserve() itself. */
  checkReservation(args) {
    const feed = this.feed();
    const reason = this.book().problem(feed, { itemId: args.itemId, portions: args.portions, name: args.name ?? '' });
    if (reason) return { ok: false, reason };
    const item = feed.items.find((i) => i.id === args.itemId);
    return { ok: true, item: item.name, portions: args.portions, pickup: `${item.pickupFrom}–${item.pickupUntil} today (${feed.date})`, where: SHOP.address, name: args.name, organisation: args.organisation || '' };
  }

  /** Hold portions for collection. Returns the receipt, or ok false with the reason. */
  reserve(args, source = 'page') {
    const check = this.checkReservation(args);
    if (!check.ok) return check;
    const receipt = this.book().reserve(this.feed(), { itemId: args.itemId, portions: args.portions, name: args.name, organisation: args.organisation }, source);
    if (receipt.ok) { this.version++; this.lastReceipt = receipt; this.render(); }
    return receipt;
  }

  // ---------- rendering ----------
  render() {
    const d = this.doc;
    if (!d) return;
    const feed = this.feed(), book = this.book();
    const date = d.querySelector('#board-date'); if (date) date.textContent = `${longDate()} · pickup times are Marrow Point time`;
    const board = d.querySelector('#board');
    if (board) {
      board.replaceChildren(...feed.items.map((i) => this.card(i, book.left(i))));
    }
    const list = d.querySelector('#reservations');
    if (list) {
      const rs = book.all();
      list.replaceChildren(...(rs.length ? rs.map((r) => this.el('li', '', `${r.code} · ${r.portions} × ${r.item} · collect ${r.pickupFrom}–${r.pickupUntil}${r.organisation ? ` · ${r.organisation}` : ''}${r.source === 'partner' ? ' · via a partner site' : ''}`)) : [this.el('li', 'muted', 'No reservations from this browser yet.')]));
    }
    const status = d.querySelector('#reserve-status');
    if (status && this.lastReceipt) status.textContent = `Reserved: ${this.lastReceipt.portions} × ${this.lastReceipt.item}. Code ${this.lastReceipt.code}. Collect ${this.lastReceipt.pickup}.`;
  }

  card(item, left) {
    const li = this.el('li', `card${left === 0 ? ' gone' : ''}`);
    li.dataset.item = item.id;
    const head = this.el('div', 'card-head');
    head.append(this.el('h3', '', item.name), this.el('span', `left${left === 0 ? ' none' : ''}`, left === 0 ? 'all reserved' : `${left} left`));
    const tags = this.el('div', 'tags');
    for (const t of item.dietary) tags.append(this.el('span', 'tag diet', LABEL(t)));
    const allergens = this.el('p', 'allergens', item.allergens.length ? `Contains: ${item.allergens.map(LABEL).join(', ')}` : 'No listed allergens');
    const meta = this.el('p', 'meta', `Pickup ${item.pickupFrom}–${item.pickupUntil} · use by ${item.useBy} · ${item.storage}${item.note ? ` · ${item.note}` : ''}`);
    const btn = this.el('button', 'reserve-btn', 'Reserve');
    btn.type = 'button'; btn.disabled = left === 0; btn.dataset.reserve = item.id;
    li.append(head, tags, allergens, meta, btn);
    return li;
  }

  el(tag, cls, text) { const e = this.doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /** Wire the page's own reserve form. */
  wire() {
    const d = this.doc, form = d.querySelector('#reserve-form');
    d.addEventListener('click', (ev) => {
      const b = ev.target.closest?.('[data-reserve]');
      if (!b || !form) return;
      form.hidden = false;
      form.elements.itemId.value = b.dataset.reserve;
      d.querySelector('#reserve-item').textContent = SHOP.surplus.find((s) => s.id === b.dataset.reserve)?.name ?? '';
      form.elements.portions.focus();
    });
    form?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = form.elements;
      const r = this.reserve({ itemId: f.itemId.value, portions: Number(f.portions.value), name: f.name.value, organisation: f.organisation.value });
      const status = d.querySelector('#reserve-status');
      if (!r.ok) { status.textContent = r.reason; return; }
      form.reset(); form.hidden = true;
    });
    d.querySelector('#reserve-cancel')?.addEventListener('click', () => { form.reset(); form.hidden = true; });
  }
}

export const App = { page: null };

if (typeof document !== 'undefined') {
  let storage = null; try { storage = window.localStorage; } catch { /* blocked */ }
  App.page = new ShopPage(document, storage);
  App.page.render();
  App.page.wire();
}
