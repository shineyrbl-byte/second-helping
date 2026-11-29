// What the coordinator shares with other agent sites (for example a shelter's own site):
// one read that checks every partner shop's public feed for a need and returns a pickup plan. It runs in a hidden
// frame on this origin, with the page's own planning code; it changes nothing.
import { SHOPS } from '../js/site-config.js';
import { HUB } from '../js/hub-data.js';
import { readFeeds, buildPlan, checkNeed } from '../js/plan.js';
import { DIETARY, ALLERGENS, CATEGORIES } from '../kit/surplus.js';
import { today, clock } from '../kit/time.js';

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: 'find_surplus',
      description: "Check every Second Helping partner shop's public surplus feed in Marrow Point for a need, and return a pickup plan: stops in order, items and portions, arrival times and pickup windows, shortfall, and items that do not fit with reasons. Read-only: it holds nothing.",
      effect: 'read', availability: 'bridge', callerOrigins: ['*'],
      inputSchema: {
        type: 'object', additionalProperties: false, required: ['people'],
        properties: {
          people: { type: 'integer', minimum: 1, maximum: 500, description: 'How many people to feed.' },
          categories: { type: 'array', maxItems: 5, items: { type: 'string', enum: CATEGORIES }, description: 'Kinds of food wanted: meal, bakery, produce, dairy, snack. Leave out for any.' },
          dietary: { type: 'array', maxItems: 7, items: { type: 'string', enum: DIETARY }, description: 'Dietary needs every item must meet.' },
          avoidAllergens: { type: 'array', maxItems: 14, items: { type: 'string', enum: ALLERGENS }, description: 'Allergens to avoid.' },
          pickupBy: { type: 'string', minLength: 5, maxLength: 5, description: 'Latest pickup start, HH:MM, Marrow Point time.' },
          start: { type: 'string', enum: HUB.starts.map((s) => s.id), description: 'Start point; defaults to the Harbour Pantry.' },
        },
      },
      async execute(args) {
        const need = { categories: [], dietary: [], avoidAllergens: [], ...args, date: today() };
        const c = checkNeed(need);
        if (!c.ok) return c;
        const start = HUB.starts.find((s) => s.id === args.start) ?? HUB.starts[0];
        const plan = buildPlan(await readFeeds(SHOPS), [], need, { start, now: clock(), speedKmh: HUB.transport.cycle });
        return { ok: true, today: need.date, start: start.name, portions: plan.portions, people: plan.people, shortfall: plan.shortfall,
          stops: plan.stops.map((s) => ({ shop: s.shop.name, network: SHOPS.find((x) => x.id === s.shop.id)?.network, eta: s.eta, window: s.window, items: s.items })),
          excluded: plan.excluded.slice(0, 8), unreadableFeeds: plan.unreadable,
          note: 'To hold food, the visitor uses the Second Helping coordinator or each shop\'s site.' };
      },
    });
  }
}

export const registerActions = BridgeActions.registerActions;
