// The store behind the shared "hold_for_collection" write: the shop's feed and reservation book, as the page's form uses them.
// It runs in the shop's own window (first-party storage), so a hold shows up on the shop's page in the same browser.
import { SHOP } from './shop-data.js';
import { buildFeed } from './feed.js';
import { Reservations } from './reservations.js';
import { today } from '../kit/time.js';

export class HoldStore {
  static itemIds() { return SHOP.surplus.map((s) => s.id); }
  constructor() {
    let storage = null; try { storage = globalThis.localStorage ?? null; } catch { /* blocked */ }
    this.feed = buildFeed(SHOP, today());
    this.book = new Reservations(storage, SHOP.id, this.feed.date);
  }
  item(id) { return this.feed.items.find((i) => i.id === id); }
  /** A problem with the request itself (before any form), or null. */
  problem(req) { return this.book.problem(this.feed, { itemId: req.itemId, portions: req.portions }); }
  summaryLines(req) {
    const i = this.item(req.itemId);
    return [`${req.portions} × ${i.name}`, `Collect today (${this.feed.date}) between ${i.pickupFrom} and ${i.pickupUntil}`, `At ${SHOP.address}`,
      i.allergens.length ? `Contains: ${i.allergens.join(', ').replace(/-/g, ' ')}` : 'No listed allergens', 'Free of charge. Please cancel by phone if plans change.'];
  }
  detailErrors(req, details) {
    const errors = {};
    if (!String(details.name ?? '').trim()) errors.name = 'Add the name of the person collecting.';
    const p = this.book.problem(this.feed, { itemId: req.itemId, portions: req.portions, name: details.name || 'x' });
    if (p) errors.request = p;
    return errors;
  }
  submit(req, details) {
    const r = this.book.reserve(this.feed, { itemId: req.itemId, portions: req.portions, name: details.name, organisation: details.organisation }, 'partner');
    return { reference: r.code, summary: `${r.portions} × ${r.item}, collect ${r.pickup} today at ${SHOP.address}`, name: details.name.trim(), organisation: (details.organisation ?? '').trim(), pickup: r.pickup, item: r.item, portions: r.portions };
  }
}
