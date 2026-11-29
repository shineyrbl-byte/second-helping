// Registers this shop's operations with the agent runtime. Each wraps a method of App.page,
// the same object the page's own reserve form uses, so the assistant follows the page's rules.
import { App } from './js/app.js';
import { NEED_PROPERTIES } from './js/need-schema.js';
import { MAX_PER_RESERVATION } from './js/reservations.js';

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.stateAction());
    actions.register(SiteActions.listAction());
    actions.register(SiteActions.reserveAction());
  }

  static stateAction() {
    return {
      name: 'get_shop_state',
      description: "Read the shop's details (address, phone, opening hours, menu), today's date and time in Marrow Point, tonight's surplus board with portions left, pickup windows, dietary tags, allergens and use-by dates, and the reservations made from this browser. Call it before answering about the board, and again in each turn that needs it: the visitor can also use the page.",
      effect: 'read',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static listAction() {
    return {
      name: 'list_surplus',
      description: "List tonight's surplus items that fit a need (dietary tags, allergens to avoid, latest pickup start), each with portions left and why it fits; items that do not fit come with the reason. Changes nothing. Use it to answer what is available for a diet, allergy or time.",
      effect: 'read',
      inputSchema: { type: 'object', additionalProperties: false, properties: NEED_PROPERTIES },
      execute: (args) => App.page.listSurplus(args),
    };
  }

  static reserveAction() {
    return {
      name: 'reserve_surplus',
      description: `Reserve portions of one surplus item for collection today, for a visitor on this page. Ask for the name of the person collecting first (and their organisation if they have one). Use an item id from website_get_shop_state or website_list_surplus. The browser asks the visitor to confirm. Returns the reservation code and pickup time, or ok false with the shop's reason. At most ${MAX_PER_RESERVATION} portions per reservation.`,
      effect: 'irreversible',
      inputSchema: {
        type: 'object', additionalProperties: false, required: ['itemId', 'portions', 'name'],
        properties: {
          itemId: { type: 'string', enum: App.page.itemIds(), description: 'Item id from website_get_shop_state.' },
          portions: { type: 'integer', minimum: 1, maximum: 100, description: 'How many portions the visitor wants.' },
          name: { type: 'string', minLength: 1, maxLength: 80, description: 'Name of the person collecting, as the visitor gave it.' },
          organisation: { type: 'string', maxLength: 80, description: 'Their food bank, shelter or group, if given.' },
        },
      },
      execute: (args) => App.page.reserve(args, 'page'),
    };
  }
}

export const registerActions = SiteActions.registerActions;
