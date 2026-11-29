// A write this site shares with other agent sites, such as a booking or an order.
// bridge-actions.js registers it.
//
// A partner's write runs in a window on this site that the visitor sees, not in the
// partner's page. This module shows there what will happen and a form for the visitor's
// own details, with the site's stylesheet. The calling assistant gets back only a
// reference and what was done, never what the visitor typed.
//
// The shop's business code: the feed and the reservation book the page's own form uses.
// (Not js/app.js, which renders the page when it loads.)
import { HoldStore } from "../js/hold-store.js";
import { COORDINATOR_ORIGINS } from "../js/site-config.js";
import { SHOP } from "../js/shop-data.js";

/**
 * Shares one write, made in one call, with the rules the page's own form uses.
 *
 * The window starts a fresh store, like a fresh page, so it cannot see what the visitor
 * did on the site's page, such as a basket. A site with no server keeps the change only
 * in this window. A real site sends it to its own server in submit.
 */
export class HoldWindowAction {
  /**
   * The sites allowed to make this write, as exact origins with the port. Never "*".
   * Only the Second Helping coordinator (js/site-config.js), never "*".
   */
  static CALLERS = COORDINATOR_ORIGINS;

  /**
   * The collector's details, which the agents never see: the fields the page's own form asks for.
   */
  static FIELDS = [
    {
      name: "name",
      label: "Name of the person collecting",
      type: "text",
      autocomplete: "name",
      maxLength: 80,
    },
    {
      name: "organisation",
      label: "Organisation (food bank, shelter, fridge…)",
      type: "text",
      autocomplete: "organization",
      maxLength: 80,
    },
  ];

  /**
   * The shop's name, for the window's header and title.
   */
  static SITE_NAME = SHOP.name;

  /**
   * The confirm button's label, which says what it does.
   */
  static CONFIRM_LABEL = "Hold it for collection";

  /**
   * Describe the shared write.
   *
   * :return: The action definition.
   */
  static definition() {
    return {
      // A name the page has no action for: the page's own visitors use reserve_surplus.
      name: "hold_for_collection",
      // Say that a window opens and that the visitor types their own details, so the agent
      // never asks for them, and what comes back.
      description: "Hold portions of one surplus item for collection today, in one call. Call list_surplus or get_shop_state first and use its item ids. A window opens on this shop's site, where the visitor checks it and types the collector's name, so never ask for names here. It returns only once the visitor has confirmed or cancelled there: with ok true, the portions are held and the window has closed. Returns the reservation code, item, portions and pickup time, or ok false with the shop's reason, such as too few portions left or the visitor cancelling.",
      // "irreversible" for a change the visitor cannot undo, such as a booking or an order,
      // or "write" for one they can. A partner's write opens this window either way.
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: HoldWindowAction.CALLERS,
      // The form below shows the change and asks the visitor to confirm or cancel, so the
      // bridge's generic dialog of the raw arguments is not needed.
      confirmsInWindow: true,
      // Only what the agent knows: which item and how many portions. Never names or contact details.
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: [
          "itemId",
          "portions",
        ],
        properties: {
          itemId: {
            type: "string",
            // An enum of real ids stops the model from inventing items.
            enum: HoldStore.itemIds(),
            description: "Item id from list_surplus or get_shop_state.",
          },
          portions: {
            type: "integer",
            minimum: 1,
            maximum: 40,
            description: "How many portions to hold.",
          },
        },
      },
      execute: HoldWindowAction.start,
    };
  }

  /**
   * Check the request with the site's rules, then ask the visitor in this window.
   *
   * :param args: The validated request.
   * :param context: The bridge's call details, with the calling site's origin.
   * :return: A refusal now, or a promise of the result or the visitor's cancel.
   */
  static start(args, context) {
    const store = new HoldStore();
    // A request the site would refuse gets no form, only the site's reason.
    const problem = store.problem(args);
    if (problem) {
      return {
        ok: false,
        reason: problem,
      };
    }
    const state = {
      store: store,
      request: args,
      caller: HoldWindowAction.hostOf(context?.callerOrigin),
      done: false,
    };
    return new Promise(HoldWindowAction.showForm.bind(null, state));
  }

  /**
   * Show what will happen and the details form, and wait for the visitor.
   *
   * :param state: The store, the request, the caller and whether the form is done.
   * :param resolve: Resolves the action with its result.
   */
  static showForm(state, resolve) {
    state.resolve = resolve;
    document.title = HoldWindowAction.SITE_NAME;
    HoldWindowAction.addStyles();
    const box = HoldWindowAction.element("main", "");
    box.append(
      HoldWindowAction.intro(state),
      HoldWindowAction.summaryCard(state),
      HoldWindowAction.form(state, box),
    );
    document.body.append(HoldWindowAction.header(), box);
    state.form.elements[HoldWindowAction.FIELDS[0].name].focus();
  }

  /**
   * Add the site's stylesheet to the page head.
   */
  static addStyles() {
    // Resolved from this module, so the bridge page's own location does not matter.
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    document.head.append(sheet);
  }

  /**
   * Make the site's header, with its name, so the visitor sees whose window this is.
   *
   * :return: The header element.
   */
  static header() {
    const header = document.createElement("header");
    header.append(HoldWindowAction.element("span", HoldWindowAction.SITE_NAME, "brand"));
    return header;
  }

  /**
   * Say which site asked for this, and where the visitor's details go.
   *
   * :param state: The window's state, with the caller's host.
   * :return: The intro section.
   */
  static intro(state) {
    const intro = HoldWindowAction.element("section", "", "intro");
    intro.append(
      HoldWindowAction.element("h1", "Hold surplus food for collection"),
      HoldWindowAction.element("p", `The assistant on ${state.caller} asked us to do this for you. Type your details here, not in the chat. When you confirm, its chat gets the reference and what was done, not your details.`),
    );
    return intro;
  }

  /**
   * Show what will happen and what it costs, with the site's own terms.
   *
   * :param state: The window's state, with the store and the request.
   * :return: The summary section.
   */
  static summaryCard(state) {
    const card = HoldWindowAction.element("section", "", "panel");
    card.setAttribute("aria-label", "What you are confirming");
    for (const line of state.store.summaryLines(state.request)) {
      card.append(HoldWindowAction.element("p", line));
    }
    return card;
  }

  /**
   * Make the details form, with the confirm button and Cancel.
   *
   * :param state: The window's state. The form and its error lines are stored on it.
   * :param box: The window's content, replaced once the visitor confirms or cancels.
   * :return: The form.
   */
  static form(state, box) {
    const form = HoldWindowAction.element("form", "", "panel");
    form.noValidate = true;
    state.form = form;
    state.messages = {};
    // A problem with the request itself, found when the visitor confirms, shows first.
    state.messages.request = HoldWindowAction.message("request");
    state.messages.request.setAttribute("role", "alert");
    const fieldset = document.createElement("fieldset");
    fieldset.append(HoldWindowAction.element("legend", "Your details"));
    for (const field of HoldWindowAction.FIELDS) {
      fieldset.append(HoldWindowAction.field(state, field));
    }
    const confirmButton = HoldWindowAction.element("button", HoldWindowAction.CONFIRM_LABEL);
    confirmButton.type = "submit";
    const cancelButton = HoldWindowAction.element("button", "Cancel", "secondary");
    cancelButton.type = "button";
    const actions = HoldWindowAction.element("div", "", "actions");
    actions.append(confirmButton, cancelButton);
    form.append(state.messages.request, fieldset, actions);
    form.addEventListener("submit", HoldWindowAction.submit.bind(null, state, box));
    cancelButton.addEventListener("click", HoldWindowAction.cancel.bind(null, state, box));
    return form;
  }

  /**
   * Make one labelled input with its error line.
   *
   * :param state: The window's state. The field's error line is stored on it.
   * :param field: The field from FIELDS.
   * :return: The field's wrapper.
   */
  static field(state, field) {
    const id = `write-${field.name}`;
    const wrap = HoldWindowAction.element("div", "", "field");
    const label = HoldWindowAction.element("label", field.label);
    label.htmlFor = id;
    const input = document.createElement("input");
    input.id = id;
    input.name = field.name;
    input.type = field.type;
    input.autocomplete = field.autocomplete;
    input.maxLength = field.maxLength;
    input.required = true;
    state.messages[field.name] = HoldWindowAction.message(field.name);
    input.setAttribute("aria-describedby", state.messages[field.name].id);
    wrap.append(label, input, state.messages[field.name]);
    return wrap;
  }

  /**
   * Check the details with the site's rules, and make the change when they pass.
   *
   * :param state: The window's state, with the form, the store and the resolver.
   * :param box: The window's content, replaced once the change is made.
   * :param event: The submit event.
   */
  static submit(state, box, event) {
    event.preventDefault();
    if (state.done) {
      return;
    }
    const details = {};
    for (const field of HoldWindowAction.FIELDS) {
      details[field.name] = state.form.elements[field.name].value;
    }
    const errors = state.store.detailErrors(state.request, details);
    HoldWindowAction.showErrors(state, errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    // The same call the page's own form makes. A real shop sends it to its own server.
    const done = state.store.submit(state.request, details);
    state.done = true;
    box.replaceChildren(HoldWindowAction.confirmation(state, done));
    state.resolve(HoldWindowAction.result(done));
  }

  /**
   * Show each error under its field, mark the field invalid, and focus the first one.
   *
   * :param state: The window's state, with the form and its error lines.
   * :param errors: The store's errors by field name, empty when all is fine.
   */
  static showErrors(state, errors) {
    let first = null;
    for (const name of Object.keys(state.messages)) {
      const text = errors[name] || "";
      state.messages[name].textContent = text;
      state.messages[name].hidden = !text;
      const input = state.form.elements[name];
      if (input) {
        input.setAttribute("aria-invalid", text ? "true" : "false");
        if (text && !first) {
          first = input;
        }
      }
    }
    first?.focus();
  }

  /**
   * Show the result in this window. Shows what was held and who collects it, so the visitor can check it here.
   *
   * :param state: The window's state, with the caller's host.
   * :param done: The store's result, with its reference.
   * :return: The confirmation section.
   */
  static confirmation(state, done) {
    const box = HoldWindowAction.element("section", "", "confirmation");
    box.append(
      HoldWindowAction.element("h2", "Held for collection"),
      HoldWindowAction.element("p", `Reservation ${done.reference}: ${done.summary}.`),
      HoldWindowAction.element("p", `Collector: ${done.name}${done.organisation ? `, ${done.organisation}` : ""}. Bring the code.`),
      HoldWindowAction.element("p", `This window closes now. The chat on ${state.caller} shows the reference too.`),
    );
    return box;
  }

  /**
   * End the action without a change, after the visitor clicks Cancel.
   *
   * :param state: The resolver, the caller's host and whether the form is done.
   * :param box: The window's content.
   */
  static cancel(state, box) {
    if (state.done) {
      return;
    }
    state.done = true;
    const notice = HoldWindowAction.element("section", "", "panel");
    notice.append(
      HoldWindowAction.element("h2", "Cancelled"),
      HoldWindowAction.element("p", `Nothing was done. This window closes now, and the chat on ${state.caller} carries on.`),
    );
    box.replaceChildren(notice);
    state.resolve({
      ok: false,
      reason: "The visitor cancelled in this site's window. Nothing was done.",
    });
  }

  /**
   * Describe the result for the calling assistant. It leaves out what the visitor typed:
   * that stays in this site's window.
   *
   * :param done: The store's result.
   * :return: The reference and what was done.
   */
  static result(done) {
    return {
      ok: true,
      reference: done.reference,
      summary: done.summary,
      item: done.item,
      portions: done.portions,
      pickup: done.pickup,
      note: "Done. The visitor checked it and typed their details in this site's window, which has now closed.",
    };
  }

  /**
   * Give the host of the calling site, for the window's text.
   *
   * :param origin: The caller's origin from the bridge, if any.
   * :return: The host, or "another site" when the origin is missing or not a URL.
   */
  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "another site";
    }
  }

  /**
   * Make an element with text and an optional class.
   *
   * :param tag: The tag name.
   * :param text: The text.
   * :param className: The class, or "" for none.
   * :return: The element.
   */
  static element(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }

  /**
   * Make a hidden error line for one field.
   *
   * :param name: The field's name, for the line's id.
   * :return: The element.
   */
  static message(name) {
    const line = HoldWindowAction.element("p", "", "field-error");
    line.id = `write-${name}-error`;
    line.hidden = true;
    return line;
  }
}
