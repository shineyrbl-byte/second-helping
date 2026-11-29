# Second Helping surplus kit

A tiny, dependency-free ES module for sharing **tonight's surplus food** between independent websites and their agents.
Use it as is from any static site, Node or browser.

## The feed: `/surplus-feed.json`

Publish it at your site's root with `Access-Control-Allow-Origin: *`. The JSON Schema is `FEED_SCHEMA` in `surplus.js`.

```json
{
  "kit": "second-helping/surplus-feed",
  "version": 1,
  "date": "2026-12-01",
  "updated": "2026-12-01T16:00:00Z",
  "shop": { "id": "lantern_cafe", "name": "Lantern Café", "address": "3 Harbour Steps, Marrow Point",
            "lat": 50.1528, "lon": -5.0662, "network": "https://lantern-cafe-dusky.vercel.app/lantern_cafe" },
  "items": [
    { "id": "lentil-soup", "name": "Red lentil soup (litre tubs)", "portions": 16, "category": "meal",
      "dietary": ["vegan", "halal", "gluten-free", "dairy-free", "nut-free"], "allergens": ["celery"],
      "pickupFrom": "19:00", "pickupUntil": "20:30", "useBy": "2026-12-03", "storage": "chilled", "note": "1 portion = 400 ml." }
  ]
}
```

| Field | Values |
|---|---|
| `category` | `meal`, `bakery`, `produce`, `dairy`, `snack` |
| `dietary` | `vegetarian`, `vegan`, `halal`, `kosher`, `gluten-free`, `dairy-free`, `nut-free` |
| `allergens` | the 14 UK/EU allergens: `celery`, `cereals-gluten`, `crustaceans`, `eggs`, `fish`, `lupin`, `milk`, `molluscs`, `mustard`, `tree-nuts`, `peanuts`, `sesame`, `soya`, `sulphites` |
| `pickupFrom` / `pickupUntil` | `HH:MM`, the shop's local time |
| `storage` | `ambient`, `chilled`, `frozen` |

## API (`kit/surplus.js`)

| Function | What it does |
|---|---|
| `validateFeed(feed)` | `{ok, errors[]}`, listing every problem; never throws. |
| `itemFits(item, need, feedDate)` | `{fits, reasons[]}` for a need `{people, categories, dietary, avoidAllergens, pickupBy, date}`, with plain-language reasons either way. |
| `verifyOffers(offers, feeds)` | Checks `{shopId, itemId, portions}` that agents relayed against published feeds. Rejects unknown shops, unknown items and inflated counts. |
| `planPickups(candidates, need, {start, now, speedKmh})` | Fewest stops first, nearest next, with arrival times checked against pickup windows. Reports shortfall and excluded items with reasons. |
| `km(a, b)` | Haversine distance. |

`kit/time.js` gives today's date and time in the shop's zone (`Europe/London` for the demo town).

## Why a feed and agents?

Agents are good at conversation (diets, allergies, "can you hold it?"), but they relay text and can drop or invent numbers.
The feed is the source of truth that **code** checks agents against, and a no-AI fallback any client can plan from.
