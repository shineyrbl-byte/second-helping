# 🍞 Second Helping

**Surplus food on the open agentic web, with no platform in the middle.**

> ✅ **Submitted to the Open Agentic Web Challenge** on 30 Nov 2026. Live: https://second-helping-delta.vercel.app · Video: https://youtu.be/-avlUVFBqcY

At closing time, cafés and bakeries throw away good food while food banks, night shelters and community fridges run short.
Today's fix is a platform that sits in the middle: it takes a cut, owns the relationship and decides who sees what.
Small shops can't build their own systems, and a volunteer can't check twenty websites at 8 pm.

Second Helping does it the open-agentic-web way:

- **Every food business keeps its own website.** Its page shows tonight's surplus board, and its own agent network answers
  visitors. It publishes a public **surplus feed** and shares two things with other agent sites:
  *what's left tonight* (a read) and *hold it for collection* (a write that opens on the shop's own site).
- **A food bank volunteer asks the Second Helping coordinator**, for example *"Dinner for 30 tonight, halal, pickups by 20:00 from
  the Harbour Pantry."* Its agent asks **each shop's own agent**, with a consent card per shop. **Code checks every offer
  against the shop's public feed**, then plans the pickups. On request, the food is held on **each shop's own site**.
- **Everything runs in the visitor's browser, on the visitor's own LLM key**, including a free OpenRouter model. Shops and
  charities host static files and pay nothing for AI.
- **The surplus kit** is a shared feed format plus the checks, so any food business can join with two files.

> Built for the **Open Agentic Web Challenge** (Cognizant AI Lab · MIT NANDA · Mozilla Otari · AWS), on the
> [MVP specification 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).

## Live

🎬 **Demo video (1:41, captioned):** https://youtu.be/-avlUVFBqcY

| Site | URL | Agent network |
|---|---|---|
| **Second Helping coordinator** | https://second-helping-delta.vercel.app | `https://second-helping-delta.vercel.app/second_helping` |
| 🥖 Crumb & Kettle Bakery | https://crumb-and-kettle-pi.vercel.app | `https://crumb-and-kettle-pi.vercel.app/crumb_and_kettle` |
| 🍲 Lantern Café | https://lantern-cafe-dusky.vercel.app | `https://lantern-cafe-dusky.vercel.app/lantern_cafe` |
| 🥕 Harbour Corner Grocer | https://harbour-grocer.vercel.app | `https://harbour-grocer.vercel.app/harbour_grocer` |

**Try it:** open the coordinator. In **⚙ AI model settings**, click **Connect with OpenRouter** (a free model; no card), then ask:
*"Dinner for 30 tonight, halal, pickups by 20:00 from the Harbour Pantry."* Or press **Plan from all shop feeds** to plan with no AI at all.
The shops are demo businesses in **Marrow Point**, the fictional town of the challenge's own examples. Times are UK time.

![Architecture](docs/architecture.svg)

## How it works

1. **The need.** The coordinator's agent fills in the need (`set_need`): people, kind of food, dietary needs, allergens to avoid, pickup-by time, start point and transport.
2. **Ask every shop.** It calls each shop's network URL. The runtime shows **a consent card per shop**, with the shop's name, host and the exact request. Nothing is sent until the visitor allows it.
3. **Each shop's own agent answers.** Its network runs **in the visitor's browser**, with no chat history and no private data. It reads its board with `list_surplus`, which runs in a hidden frame **on the shop's own origin**, with the shop's own code.
4. **Code checks the agents.** `plan_pickups` re-reads every shop's public `/surplus-feed.json`:
   - It **rejects any item or portion count the feed doesn't list** (an invented "beef burgers", or 99 pasties when 14 exist).
   - It corrects under-counts to the feed.
   - It tops up a shortfall from fitting items no agent named.

   Then it plans the fewest stops, nearest first, with arrival times checked against each pickup window.
5. **Hold on the shop's site.** When asked, each shop's agent calls `hold_for_collection`, which **opens the shop's own window**. The visitor types the collector's name there and confirms. The coordinator gets only the hold code (`record_hold`), and the name never reaches any model.
6. **No AI? Still works.** "Plan from all shop feeds" runs the same planner over the public feeds, and each shop's own reserve form works without the assistant.

| | |
|---|---|
| ![Coordinator](docs/screenshots/live-coordinator-top.png) | ![Plan](docs/screenshots/live-coordinator-plan.png) |
| ![Consent card](docs/screenshots/consent-card.png) | ![Hold window](docs/screenshots/hold-window.png) |
| ![Lantern Café](docs/screenshots/live-lantern_cafe.png) | ![Shop board with partner hold](docs/screenshots/shop-board-with-partner-hold.png) |

## How it uses the open agentic web specification

| Spec requirement (MVP 0.3) | In Second Helping |
|---|---|
| Public `.json` describing the agent network | Each site publishes `agent-manifest.json` and `<network>.network.json` (Neuro SAN data model, resolved JSON), CORS `*`. |
| Runtime that runs the network in the browser | The unmodified agentify-website runtime (nsDeploy-based), vendored in `toolkit/runtime/` and copied into every site. |
| Interface for users and agents | Each site's chat. Each network is callable by URL from other agent sites, and the coordinator **calls three peers**. |
| Interface to configure LLM and keys | ⚙ AI model settings: BYOK, Connect with OpenRouter (free) or Otari. The default router is hosted Otari. |
| Interacts with the website | `website_*` tools from registered site actions: `get_shop_state`, `list_surplus`, `reserve_surplus` (irreversible, with its own dialog), `get_hub_state`, `set_need`, `plan_pickups`, `record_hold`. |
| Called by other agentic websites | Shops share `get_shop_state` and `list_surplus` with any site (`"*"`, public board facts) and `hold_for_collection` with the coordinator only. The coordinator shares `find_surplus` with any site. |
| Consent before contacting another origin | A card per shop. Decline sends **nothing** to that shop (tested, E12). |
| Peer runs on the caller's router; key never sent to peers | Tested: every model request goes to the visitor's router; no site ever receives the key (E13–E14). |
| Private context deny-by-default | Shop networks get only the request text. Collector names stay in the shop's window (E9). |
| Writes shown and confirmed; unknown outcomes reported | Holds are confirmed in the shop's own window. A hold window that times out is reported as "can't confirm", never retried. |
| Bounded execution | The runtime's limits: 4 partner calls per message, 1 per partner. The coordinator asks each shop once. |
| No central registry | Shops are found by URL. The coordinator lists them in its own network and `allowed_peers`, and each shop's feed and network are discoverable from its manifest (`x-second-helping`). |

## The surplus kit: join with two files

[`kit/`](kit) is the reusable building block: a feed format, a JSON Schema and the checks, as a dependency-free ES module.
A food business adds:
1. **`/surplus-feed.json`**: tonight's items, with portions, dietary tags, the 14 UK/EU allergens, pickup window, use-by, storage and category.
2. **Its agent network**, with the two shared actions (read the board, hold for collection), generated from `shop/` by `scripts/build-sites.mjs`.

See [kit/README.md](kit/README.md) for the format and API.

## Tests

- `npm test`: 16 unit tests (kit, shop core, coordinator planning).
- `npm run e2e`: **16/16 end-to-end checks** with the four real sites, the real runtime and headless Chrome, plus a scripted model, so no AI key is needed. It covers consent cards, nothing sent before Allow, shop networks offered only their bridged actions, bridge reads on each shop's origin, the feed check rejecting an invented offer, a hold confirmed in the shop's popup window, cancel, decline, and the key and collector name never going where they shouldn't. See [docs/TESTING.md](docs/TESTING.md).
- Live runs on a free OpenRouter model shaped the design (also in TESTING.md).

## Run it locally

```bash
npm install                     # playwright-core for the e2e test (uses your installed Chrome)
npm run build                   # generates sites/ for local origins and validates every network (0 warnings)
npm run dev                     # coordinator http://127.0.0.1:8080, shops http://localhost:8081-8083
npm test && npm run e2e
```

Deploy: `node scripts/deploy.mjs` deploys the four sites to Vercel (free), reads their real URLs, rewires them to each other and redeploys.

## Project layout

```
kit/                 surplus feed format, validator, offer verification, pickup planner (MIT, no dependencies)
shop/                the shop site template: page, actions, bridge (shared reads + hold window), network template
shops/<id>.js        each demo shop's data
hub/                 the Second Helping coordinator site
toolkit/             vendored agentify-website skill: runtime (Apache 2.0, pinned), build and check scripts
scripts/             build-sites (generate + validate), serve/dev, deploy, live screenshots
tests/               unit tests; e2e/ (headless Chrome + scripted router)
docs/                architecture, testing, screenshots
```

## Limitations (honest)

- **Demo shops in a fictional town.** Their boards come from sample data, dated today by a tiny edge function. Reservations are kept in the visitor's browser on each shop's origin. A real shop would store holds on its own server, so a hold made through a partner would also reduce what its feed lists.
- **Free models are flaky.** Free OpenRouter models hit upstream rate limits and provider errors. Second Helping reports those as provider failures and never claims a hold it didn't get. The no-AI planner always works.
- **The runtime's patched `write` effect** runs page writes (`set_need`, `plan_pickups`) without a dialog, which the skill documents. Every irreversible action needs confirmation.
- **The model can still word things badly.** The facts it relays are checked by code, but its summary is written by the model.

## Built with AI assistance

Built with Claude Code (Anthropic) as a coding assistant. Runtime models are whatever the visitor chooses: free OpenRouter models, Otari, or any OpenAI-compatible router.

MIT licence for Second Helping's code. `toolkit/runtime/` is Apache 2.0 (see `toolkit/UPSTREAM.md`).
