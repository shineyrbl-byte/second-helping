// Coordinator logic: read partner shops' public feeds, verify what agents relay, and plan pickups.
// fetch is injected so the tests run without a network.
import { validateFeed, verifyOffers, planPickups } from '../kit/surplus.js';

/** Fetch and validate each shop's /surplus-feed.json. Returns [{shop, url, ok, feed?, error?}]. */
export async function readFeeds(shops, fetchFn = fetch) {
  return Promise.all(shops.map(async (s) => {
    const url = new URL('surplus-feed.json', s.base).href;
    try {
      const res = await fetchFn(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) return { shop: s, url, ok: false, error: `feed answered ${res.status}` };
      const feed = await res.json();
      const v = validateFeed(feed);
      if (!v.ok) return { shop: s, url, ok: false, error: `invalid feed: ${v.errors.slice(0, 3).join('; ')}` };
      if (feed.shop.id !== s.id) return { shop: s, url, ok: false, error: `feed is for "${feed.shop.id}", expected "${s.id}"` };
      return { shop: s, url, ok: true, feed };
    } catch (e) {
      return { shop: s, url, ok: false, error: e?.name === 'TimeoutError' ? 'feed timed out' : 'feed unreachable' };
    }
  }));
}

/**
 * Verify offers (from agents) against feeds, then plan. With no offers, plan from every item in every feed
 * (the no-AI path). Returns the plan plus what was rejected and which feeds could not be read.
 */
export function buildPlan(feeds, offers, need, opts) {
  const good = feeds.filter((f) => f.ok).map((f) => f.feed);
  const all = good.flatMap((f) => f.items.map((i) => ({ shopId: f.shop.id, itemId: i.id })));
  const fromAgents = Boolean(offers?.length);
  const { verified, rejected } = verifyOffers(fromAgents ? offers : all, good);
  // The feed is the source of truth: an offered item counts with the portions its feed lists.
  // (Agents relay text and can drop digits; inflated counts were already rejected above.)
  const corrected = [];
  for (const v of verified) if (v.portions < v.item.portions) { corrected.push({ shop: v.shop.name, item: v.item.name, said: v.portions, feed: v.item.portions }); v.portions = v.item.portions; }
  let plan = planPickups(verified, need, opts), toppedUp = [];
  // Still short? Top up with fitting items on the same feeds that no assistant named, so a forgetful answer cannot leave people short.
  if (fromAgents && plan.shortfall > 0) {
    const named = new Set(verified.map((v) => `${v.shop.id}/${v.item.id}`));
    const extra = verifyOffers(all.filter((o) => !named.has(`${o.shopId}/${o.itemId}`)), good).verified;
    const withExtra = planPickups([...verified, ...extra], need, opts);
    if (withExtra.portions > plan.portions) {
      toppedUp = withExtra.stops.flatMap((st) => st.items.filter((it) => !named.has(`${st.shop.id}/${it.id}`)).map((it) => ({ shop: st.shop.name, item: it.name, portions: it.portions })));
      plan = withExtra;
    }
  }
  return { ...plan, verifiedOffers: verified.length, rejected: rejected.map((r) => ({ ...r.offer, reason: r.reason })), corrected, toppedUp,
    unreadable: feeds.filter((f) => !f.ok).map((f) => ({ shop: f.shop.name, error: f.error })),
    source: fromAgents ? (toppedUp.length ? 'agent offers, verified against feeds, topped up from feeds' : 'agent offers, verified against feeds') : 'all published feeds' };
}

/** Normalise a need from the form or an action, refusing what makes no sense. */
export function checkNeed(n) {
  if (!Number.isInteger(n.people) || n.people < 1 || n.people > 500) return { ok: false, reason: 'People must be a whole number from 1 to 500.', field: 'people' };
  if (n.pickupBy && !/^([01]\d|2[0-3]):[0-5]\d$/.test(n.pickupBy)) return { ok: false, reason: 'Pickup-by time must be HH:MM, 24-hour.', field: 'pickupBy' };
  return { ok: true };
}
