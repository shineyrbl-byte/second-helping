# 🍞 Second Helping

**Surplus food on the open agentic web: no platform in the middle.**

At closing time, cafés and bakeries throw away good food, while food banks, shelters and community fridges run short.
Today's fix is a platform that takes a cut and owns the relationship. Small shops can't build their own systems, and a
charity can't check twenty websites at 8 pm.

**Second Helping uses the [open agentic web](https://github.com/cognizant-ai-labs/agentic-web) instead:**

- **Every food business keeps its own website** and adds a small agent network with two shared actions:
  *what surplus do you have tonight?* (a read: items, portions, allergens, pickup window, use-by) and *reserve it*
  (a write that opens on the shop's own page, where it is confirmed).
- **A charity, shelter or community-fridge volunteer** asks the Second Helping coordinator: *"Dinner for 30 tonight,
  halal, pickup by 8 pm."* Its agent asks each shop's agent, after a consent card per shop, totals what fits,
  plans the pickups and reserves at each shop.
- **Everything runs in the visitor's browser, on the visitor's own LLM key.** Shops and charities host static files and
  pay nothing for AI.
- **The surplus kit** is a shared item format and a drop-in actions file, so any food site can join with two files.

> Built for the **Open Agentic Web Challenge** (Cognizant AI Lab · MIT NANDA · Mozilla Otari · AWS).

_Work in progress._
