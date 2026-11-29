// Builds a shop's published surplus feed (Second Helping kit format) from its data and today's date.
// Used by the feed endpoint, the page, the bridge reads and the tests: one source of truth.
import { KIT, VERSION, validateFeed } from '../kit/surplus.js';
import { addDays } from '../kit/time.js';

/**
 * :param shop: SHOP from js/shop-data.js
 * :param date: the shop's local date, YYYY-MM-DD
 * :param networkUrl: the shop's agent network URL (optional)
 */
export function buildFeed(shop, date, networkUrl) {
  const feed = {
    kit: KIT, version: VERSION, date, updated: `${date}T16:00:00Z`,
    shop: { id: shop.id, name: shop.name, address: shop.address, lat: shop.lat, lon: shop.lon, ...(networkUrl ? { network: networkUrl } : {}) },
    items: shop.surplus.map((s) => ({
      id: s.id, name: s.name, portions: s.portions, dietary: s.dietary ?? [], allergens: s.allergens ?? [],
      pickupFrom: s.pickupFrom, pickupUntil: s.pickupUntil, useBy: addDays(date, s.useByDays ?? 0),
      storage: s.storage ?? 'ambient', ...(s.category ? { category: s.category } : {}), ...(s.note ? { note: s.note } : {}),
    })),
  };
  const v = validateFeed(feed);
  if (!v.ok) throw new Error(`invalid feed for ${shop.id}: ${v.errors.join('; ')}`);
  return feed;
}
