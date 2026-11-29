// Registers the coordinator page's operations with the agent runtime. Each wraps a method of App.page,
// which the page's own form and buttons use too.
import { App } from './js/app.js';
import { DIETARY, ALLERGENS, CATEGORIES } from './kit/surplus.js';
import { HUB } from './js/hub-data.js';

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.stateAction());
    actions.register(SiteActions.needAction());
    actions.register(SiteActions.planAction());
    actions.register(SiteActions.holdAction());
  }

  static stateAction() {
    return {
      name: 'get_hub_state',
      description: "Read today's date and time in Marrow Point, the current need (people, dietary needs, allergens to avoid, pickup-by time, start point, transport), the partner shops with their network URLs and feed status, the current pickup plan and the holds recorded. Call it first in each turn: the visitor can also use the page.",
      effect: 'read',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static needAction() {
    return {
      name: 'set_need',
      description: 'Fill in the need form with what the visitor asked for. Give only the fields the visitor mentioned; the rest stay. Returns the updated need, or ok false with the reason. Changes only the form.',
      effect: 'write',
      inputSchema: {
        type: 'object', additionalProperties: false,
        properties: {
          people: { type: 'integer', minimum: 1, maximum: 500, description: 'How many people to feed.' },
          categories: { type: 'array', maxItems: 5, items: { type: 'string', enum: CATEGORIES }, description: 'Kinds of food wanted: meal, bakery, produce, dairy, snack. Leave out for any.' },
          dietary: { type: 'array', maxItems: 7, items: { type: 'string', enum: DIETARY }, description: 'Dietary needs every item must meet.' },
          avoidAllergens: { type: 'array', maxItems: 14, items: { type: 'string', enum: ALLERGENS }, description: 'Allergens to avoid.' },
          pickupBy: { type: 'string', minLength: 5, maxLength: 5, description: 'Latest time to start a pickup, HH:MM 24-hour, Marrow Point time.' },
          start: { type: 'string', enum: HUB.starts.map((s) => s.id), description: 'Where pickups start, from get_hub_state options.starts.' },
          transport: { type: 'string', enum: Object.keys(HUB.transport), description: 'walk, cycle or car.' },
        },
      },
      execute: (args) => App.page.setNeed(args),
    };
  }

  static planAction() {
    return {
      name: 'plan_pickups',
      description: "Plan pickups for the current need and show the plan on the page. Pass offers: the items the shops' assistants named, as {shopId, itemId, portions}, with shop ids from get_hub_state and item ids exactly as the shops gave them. The page checks every offer against that shop's public surplus feed and rejects any item or portion count the feed does not list, then plans the fewest stops in order, with arrival times and pickup windows. With no offers, it plans from all feeds. An offered item counts with the portions its feed lists, and if the offers leave a shortfall, fitting items on the feeds that no shop named are added. Returns the plan, rejected offers, counts corrected to the feed, items added from feeds, and unreadable feeds.",
      effect: 'write',
      inputSchema: {
        type: 'object', additionalProperties: false,
        properties: {
          offers: {
            type: 'array', maxItems: 40, description: 'Items the shops offered. Leave out to plan from all feeds.',
            items: { type: 'object', additionalProperties: false, required: ['shopId', 'itemId'], properties: {
              shopId: { type: 'string', enum: App.page.shopIds(), description: 'Shop id from get_hub_state.' },
              itemId: { type: 'string', maxLength: 60, description: 'Item id exactly as the shop gave it.' },
              portions: { type: 'integer', minimum: 1, maximum: 500, description: 'Portions the shop said are available.' },
            } },
          },
        },
      },
      execute: (args) => App.page.planPickups(args),
    };
  }

  static holdAction() {
    return {
      name: 'record_hold',
      description: "Record a hold a shop made (after its window closed with ok true), so the plan shows it. Use the code, item, portions and pickup exactly as the shop returned them. Returns the holds, or ok false with the reason.",
      effect: 'write',
      inputSchema: {
        type: 'object', additionalProperties: false, required: ['shopId', 'code'],
        properties: {
          shopId: { type: 'string', enum: App.page.shopIds(), description: 'Shop id from get_hub_state.' },
          code: { type: 'string', minLength: 7, maxLength: 7, description: 'The hold code, like SH-AB12.' },
          item: { type: 'string', maxLength: 80, description: 'Item name the shop returned.' },
          portions: { type: 'integer', minimum: 1, maximum: 500, description: 'Portions held.' },
          pickup: { type: 'string', maxLength: 40, description: 'Pickup time the shop returned.' },
        },
      },
      execute: (args) => App.page.recordHold(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
