# Devpost submission: Open Agentic Web Challenge

> ✅ **SUBMITTED on Devpost, 30 Nov 2026.**
>
> Deadline: **11 Jan 2027, 16:00 UTC** (21:30 IST). Video: **under 2 minutes**, public on YouTube, **you explaining it in your own
> voice** (no AI narration), showing the project running in a browser. Add at least one screenshot.

**Project name:** Second Helping

**Tagline:** Surplus food on the open agentic web: local shops keep their own sites and agents; a food bank's agent asks each one, code checks every offer against the shop's public feed, and food is held on the shop's own site.

**URL of the open agentic website:** https://second-helping-delta.vercel.app
(peer sites: https://crumb-and-kettle-pi.vercel.app · https://lantern-cafe-dusky.vercel.app · https://harbour-grocer.vercel.app)

**Code:** https://github.com/shineyrbl-byte/second-helping

**Video (public, 1:41):** https://youtu.be/-avlUVFBqcY. Captioned, no narration: the live sites, a real run on a free OpenRouter model, and the shop hold window from the e2e run. The rules ask for the entrant's own voice; to add it, record over `video/final/second-helping-demo.mp4`.

**Screenshots (docs/screenshots/):** live-coordinator-top, live-coordinator-plan, consent-card, hold-window, live-lantern_cafe, shop-board-with-partner-hold, live-partner-shops, architecture (docs/architecture.svg)

**Mozilla Otari:** not used for the demo. I used OpenRouter's free models through the sites' "Connect with OpenRouter" button. Hosted Otari is the sites' default router, so visitors with an Otari key can use it. (If you do use Otari before submitting, add your Otari account email and one sentence on a problem you hit.)

---

## Description (paste into "About the project")

### The problem
At closing time, cafés, bakeries and grocers throw away good food, while food banks, night shelters and community fridges go short.
The usual fix is a platform in the middle that takes a cut, owns the relationship and decides who sees what. Small shops can't
build their own systems, and a volunteer can't check twenty websites at 8 pm.

### What it does
Second Helping does it the open-agentic-web way: **no platform in the middle.**
- **Every food business keeps its own website and its own agent.** Each shop page shows tonight's surplus board, has its own reserve form and an assistant for its own visitors, and publishes a public surplus feed. Each shop shares two things with other agent sites: *what's left tonight* (a read, open to any site) and *hold it for collection* (a write that opens on the shop's own site).
- **A volunteer asks the Second Helping coordinator:** "Dinner for 30 tonight, halal, pickups by 20:00 from the Harbour Pantry." The coordinator's agent asks **each shop's own agent**, with **a consent card per shop**. Each shop's network runs in the volunteer's browser and reads its board on the shop's own origin.
- **Code checks the agents.** Agents relay text, and text can drop or invent numbers. So before planning, the coordinator re-reads every shop's public feed and **rejects any item or portion count the feed doesn't list**. It corrects under-counts and tops up a shortfall from the feeds. Then it plans the fewest stops, with arrival times checked against each pickup window.
- **Holds happen on the shop's own site.** Asked to hold, each shop's agent opens the shop's own window. The volunteer types the collector's name there and confirms, and the coordinator gets back only the hold code. **The name never reaches any model.**
- **It runs on the visitor's own key, including a free model.** The shops and the charity host static files and pay nothing for AI. With no AI at all, "Plan from all shop feeds" still works.

### How we built it
- **Four sites on four origins** (Vercel, static), built on the **open agentic web MVP spec 0.3**:
  - each site publishes `agent-manifest.json` and a Neuro SAN network as JSON;
  - each runs the **unmodified browser runtime** from the challenge's agentify-website skill;
  - each exposes site actions as `website_*` tools and shares actions through its action bridge.
- **The surplus kit:** a small, dependency-free module with a feed format (JSON Schema), validator, need matching (diet, the 14 UK/EU allergens, food category, pickup time), **offer verification** and a pickup planner. It's how any food business joins with two files.
- **A shop template plus a generator** build each shop's site from its data and validate every network with the toolkit's `build_network.mjs`, with **0 warnings**. The toolkit's `check_partner.mjs` confirms the live coordinator can call every shop.
- **Testing:**
  - 16 unit tests.
  - A **16-check end-to-end test in headless Chrome with a scripted model**, so no key is needed:
    - consent cards, with nothing sent before Allow and nothing after Decline;
    - shop networks offered only their bridged actions, and bridge reads on each shop's origin;
    - the feed check rejecting an invented "beef burgers" offer;
    - a hold confirmed in the shop's popup window, plus a cancelled hold;
    - the key going only to the router, and the collector's name never reaching a model.

### Challenges
Live runs on free models taught us the most:
- **Short counts:** the shops' agents relayed 7 of 16 soups, so the plan showed a false shortfall. The feed is now the source of truth.
- **Misattributed errors:** a free provider's HTTP 502 was reported as the shop failing. The coordinator now tells provider failures from shop refusals.
- **Timeouts:** a hold window left open past its 3-minute limit is reported as "can't confirm", the spec's unknown outcome, and never retried.
- **Unhelpful plans:** "dinner for 30" was first planned as vegetable boxes and yoghurt. Food categories fixed that.

### What's next
- Real shops: a shop server so holds reduce the published feed, and a staff screen to post the board in a minute.
- More peers: a shelter's own site calling the coordinator (it already shares `find_surplus` with any site).
- Listing on the open agentic web directory, so other agents can find food.

### Built with
open agentic web MVP spec 0.3 · agentify-website runtime (nsDeploy) · Neuro SAN network format · JavaScript (ES modules) · Vercel (static + edge function) · OpenRouter free models / Otari (BYOK) · Playwright (tests) · Node test runner

### AI assistance
Built with Claude Code (Anthropic) as a coding assistant. The demo video narration is my own voice.

---

## Video script (under 2:00), for you to record

**Setup before recording**
- Open https://second-helping-delta.vercel.app in Chrome. Connect with OpenRouter in ⚙ AI model settings (free). If the free model is busy, switch the Model under Advanced settings to another `:free` model with tool support, for example `nvidia/nemotron-3.5-super-vl:free`.
- Have https://crumb-and-kettle-pi.vercel.app open in a second tab.
- Record the screen with QuickTime (File → New Screen Recording, with the microphone on) or OBS. Speak naturally; you don't need to read word for word.

| Time | On screen | What you say |
|---|---|---|
| 0:00–0:12 | Coordinator page, top | "Every evening, cafés throw away good food while food banks run short. Second Helping fixes that without a platform in the middle, using the open agentic web." |
| 0:12–0:25 | Switch to the bakery tab, then scroll its board | "Each shop keeps its own website and its own agent. This bakery publishes tonight's surplus, with portions, allergens and pickup times, as a public feed, and shares what's left with other agent sites." |
| 0:25–0:45 | Coordinator chat: type "Dinner for 30 tonight, halal, pickups by 20:00 from the Harbour Pantry". Click Allow on each card. | "I'm a food bank volunteer. I ask the coordinator. It asks each shop's own agent. I approve each shop on a card, and nothing is sent before I do. Each shop's agent runs right here in my browser, on my own free key." |
| 0:45–1:05 | The plan appears in chat and on the page. Expand "Rejected by the feed check" if shown. | "Agents relay text, and text can be wrong, so code checks every offer against each shop's public feed before planning. Here's the plan: which shop, when to arrive, what to collect, all within the pickup windows." |
| 1:05–1:30 | Type "Hold the pasties at Crumb & Kettle". Click Allow, then Open; the shop window appears. Type a name and confirm. | "To hold the food, the shop's own website opens. I type the collector's name here, on the shop's site, and it never goes to any AI. The coordinator only gets the hold code." |
| 1:30–1:45 | The bakery tab: reload and show the reservation "via a partner site" | "And the bakery sees the hold on its own page." |
| 1:45–1:58 | Coordinator "How it works", or the GitHub README diagram | "Four independent sites, no central server, open source. Any food business can join with two files. Second Helping: tonight's surplus, to the people who need it." |

**If the free model fails during recording:** say "the free model is busy", then click **Plan from all shop feeds** to show the no-AI plan. Retry the chat in a minute.

**YouTube title:** Second Helping: surplus food on the open agentic web (Open Agentic Web Challenge)
**Description:**
```
Local shops keep their own websites and agents. A food bank's agent asks each one (consent card per shop), code checks every offer against the shop's public surplus feed, plans the pickups, and the food is held on each shop's own site. Runs in the browser on the visitor's own key (free model works). No platform in the middle.

Live: https://second-helping-delta.vercel.app
Code: https://github.com/shineyrbl-byte/second-helping

Open Agentic Web Challenge (Cognizant AI Lab, MIT NANDA, Mozilla Otari, AWS).
```
