// A shop's reservation book. The demo keeps it in the browser's storage on the shop's own origin;
// a real shop would send reservations to its own server in reserve().
export class Reservations {
  constructor(storage, shopId, date) {
    this.storage = storage; this.key = `second-helping.${shopId}.reservations`; this.date = date;
  }
  all() {
    try { return (JSON.parse(this.storage?.getItem(this.key) ?? '[]')).filter((r) => r.date === this.date); } catch { return []; }
  }
  reserved(itemId) { return this.all().filter((r) => r.itemId === itemId && r.status !== 'cancelled').reduce((n, r) => n + r.portions, 0); }
  /** Portions still free for an item, given the feed's count. */
  left(item) { return Math.max(0, item.portions - this.reserved(item.id)); }

  /** Read-only check used by both the page and the reserve action. Returns a reason or null. */
  problem(feed, req) {
    const item = feed.items.find((i) => i.id === req.itemId);
    if (!item) return `There is no item "${req.itemId}" on tonight's board.`;
    if (!Number.isInteger(req.portions) || req.portions < 1) return 'Ask for at least 1 portion.';
    const left = this.left(item);
    if (left === 0) return `${item.name} is fully reserved.`;
    if (req.portions > left) return `Only ${left} portion${left === 1 ? '' : 's'} of ${item.name} left.`;
    if (req.portions > MAX_PER_RESERVATION) return `One reservation can hold up to ${MAX_PER_RESERVATION} portions.`;
    if ('name' in req && !String(req.name ?? '').trim()) return 'Add the name of the person collecting.';
    return null;
  }

  /** Make a reservation (after problem() returned null). Returns the receipt. */
  reserve(feed, req, source) {
    const reason = this.problem(feed, req);
    if (reason) return { ok: false, reason };
    const item = feed.items.find((i) => i.id === req.itemId);
    const code = makeCode();
    const r = { code, date: this.date, itemId: item.id, item: item.name, portions: req.portions, name: String(req.name ?? '').trim().slice(0, 80),
      organisation: String(req.organisation ?? '').trim().slice(0, 80), pickupFrom: item.pickupFrom, pickupUntil: item.pickupUntil, source, status: 'held', at: new Date().toISOString() };
    const list = (() => { try { return JSON.parse(this.storage?.getItem(this.key) ?? '[]'); } catch { return []; } })();
    list.push(r);
    try { this.storage?.setItem(this.key, JSON.stringify(list)); } catch { /* storage blocked: the receipt still stands for this page */ }
    return { ok: true, code, item: item.name, portions: r.portions, pickup: `${item.pickupFrom}–${item.pickupUntil}`, date: this.date, left: this.left(item) };
  }
}

export const MAX_PER_RESERVATION = 40;
function makeCode() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = ''; const rnd = globalThis.crypto?.getRandomValues ? globalThis.crypto.getRandomValues(new Uint8Array(4)) : [1, 2, 3, 4].map(() => Math.floor(Math.random() * 256));
  for (const b of rnd) s += a[b % a.length];
  return `SH-${s}`;
}
