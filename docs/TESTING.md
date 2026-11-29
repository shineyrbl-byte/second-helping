# Testing

## Unit tests: `npm test`
16 Node tests for the surplus kit (feed format, validation, need matching, categories, offer verification, pickup planning),
the shop core (feed builder, reservation book, shop time zone) and the coordinator logic (reading feeds, building plans,
feed-is-the-source-of-truth corrections and top-ups).

## End-to-end test: `npm run e2e`
The four real sites, the real browser runtime, headless Google Chrome (via `playwright-core`), and a **scripted model**
(`tests/e2e/mock-router.mjs`), so it needs no AI key and gives the same result every run. It plays the coordinator and each
shop's assistant by their system prompts. Its streaming format is adapted from the agentic-web repo's linking checks.

| Check | What it proves |
|---|---|
| E0 | The coordinator boots with the visitor's saved setup (a fake key for the scripted router, on the coordinator's origin only). |
| E1 | One consent card per shop, naming the shop, its host and the request. |
| E2 | Nothing reaches a shop's server before the visitor allows it. |
| E3 | Each shop's own network runs in the visitor's browser and is offered only what its bridge shares (two reads and the hold), never the shop page's own `reserve_surplus`. |
| E4 | Each shop's board is read on its own origin through its action bridge. |
| E5 | An **invented offer** the model passes to `plan_pickups` is rejected by the feed check. |
| E6 | The plan covers 30 people with halal meals and is shown on the page. |
| E7 | The hold opens in the **bakery's own window** (`localhost:8081/bridge/action-bridge.html`). |
| E8 | The coordinator gets the hold code and records it on its page. |
| E9 | The collector's name and organisation, typed in the shop's window, **never reach any model request**. |
| E10 | The bakery's own page shows the hold, marked "via a partner site". |
| E11 | Cancelling in the shop's window holds nothing, and the coordinator says so. |
| E12 | Declining a consent card sends **nothing at all** to that shop. |
| E13 | Every model request goes to the visitor's router, with their key and model. |
| E14 | **No site ever receives the key**: no `Authorization` header, and no key cookie at any shop. |
| E15 | No page errors. |

Latest result: **16/16**, three consecutive runs (`tests/e2e/last-run.json` holds the last one, with every model request's role and step).

## Live runs (real model)
On a free OpenRouter model, the coordinator asked all three shops (a card each), each shop's network read its board through its
bridge, and the plan covered 30 people. Live runs found three issues the scripted test now guards against or the code now handles:
agents relaying fewer portions than the feeds list (the feed is now the source of truth, with top-ups), a free provider's HTTP 502
reported as the shop's failure (the coordinator now tells them apart), and a hold window left open past its 3-minute limit
(reported as "can't confirm", the spec's unknown outcome).
