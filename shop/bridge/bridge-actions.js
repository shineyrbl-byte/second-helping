// What this shop shares with other agent sites through its action bridge:
// two reads of tonight's public board (any site), and one write, holding portions, which
// opens in this shop's own window (only the Second Helping coordinator may ask for it).
// The bridge frame has no page, so the reads use the page's own code on a fresh book.
import { ShopPage } from '../js/app.js';
import { NEED_PROPERTIES } from '../js/need-schema.js';
import { HoldWindowAction } from './hold-window-action.js';

class BridgeActions {
  /** The board is public (the page and /surplus-feed.json show the same facts), so any site may read it. */
  static READERS = ['*'];

  static registerActions(actions) {
    actions.register(BridgeActions.stateAction());
    actions.register(BridgeActions.listAction());
    actions.register(HoldWindowAction.definition());
  }

  static page() { return new ShopPage(null, null); }

  static stateAction() {
    return {
      name: 'get_shop_state',
      description: "Read the shop's details (address, phone, opening hours, menu), today's date and time in Marrow Point, and tonight's surplus board with portions on the board, pickup windows, dietary tags, allergens and use-by dates. Holds made since the board was published may reduce what is left; hold_for_collection checks.",
      effect: 'read', availability: 'bridge', callerOrigins: BridgeActions.READERS,
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: () => { const s = BridgeActions.page().getState(); delete s.reservationsMadeHere; delete s.lastReceipt; return s; },
    };
  }

  static listAction() {
    return {
      name: 'list_surplus',
      description: "List tonight's surplus items that fit a need (dietary tags, allergens to avoid, latest pickup start), each with portions and why it fits; items that do not fit come with the reason. Changes nothing.",
      effect: 'read', availability: 'bridge', callerOrigins: BridgeActions.READERS,
      inputSchema: { type: 'object', additionalProperties: false, properties: NEED_PROPERTIES },
      execute: (args) => BridgeActions.page().listSurplus(args),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
