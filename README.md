# رشّة — Rashsha

A watering planner for potted plants. It reads a real seven-day forecast, works out what a
plant actually needs each day from temperature, rain, humidity, pot size and soil, and turns
that into litres. It also shows what the last four weeks would have cost if you had watered
every day.

**Live site:** https://minahany.github.io/rashsha/

## What it does

- **Plan in four steps.** Pick a plant (from a photo or a list), pot size, soil, indoors or
  outdoors, and a city. You get seven days: water or no water, how many litres, and the next
  watering date.
- **Every number is visible.** Tap any day to see that day's temperature, rain, humidity,
  reference evaporation, the plant's demand in litres, the rain credit, the soil depletion
  before the decision, and the decision itself.
- **Savings over 28 days.** The savings screen uses the last four weeks of real weather for the
  chosen city and compares Rashsha's plan with watering every day.
- **Your plants stay in your browser.** Saved plants live in `localStorage`, with the last time
  each was watered and a reminder when a watering day has passed.
- **Arabic first, English on a switch.** Right-to-left by default, full English translation,
  dark and light themes.

## How the water model works

Per day, for one plant:

1. **Reference evaporation** `ET0 = 0.0023 × Ra × (Tmean + 17.8) × √(Tmax − Tmin)` — Hargreaves,
   with `Ra` (extraterrestrial radiation, FAO-56 chapter 3) from the city's latitude and the day
   of the year, converted to mm/day by ×0.408.
2. **Plant demand** `ETc = ET0 × Kc × Kplace × Khum`, where `Kc` is the plant's crop coefficient,
   `Kplace` is 0.65 indoors or 1.0 outdoors, and `Khum = clamp(1 − (RH − 50) × 0.006, 0.75, 1.30)`.
3. **Pot geometry** — the pot is treated as a cylinder whose height is twice its radius:
   `r = ∛(V / 2π)`, surface area `A = πr²`.
4. **Demand in litres** `= ETc × A`, because 1 mm over 1 m² is exactly 1 litre.
5. **Soil capacity** `= pot litres × soil share` (loam 18%, clay 24%, sandy 10%, cactus mix 7%).
6. **Watering rule** — each day the deficit grows by the demand and shrinks by the rain credit
   (`0.8 × rain × A`, outdoors only). When the deficit passes half the capacity, the pot is
   refilled to capacity and that volume is the day's watering.

Assumptions, all stated on the site: the pot starts full, allowed depletion is 50%, effective
rain is 80% of what falls, and this is an estimate — no sensors, no direct measurement.

## Data

- Weather: [Open-Meteo](https://open-meteo.com/) forecast API, no key, no signup.
  `past_days=28&forecast_days=7` in a single call.
- If the forecast cannot be reached, the site switches to a manual mode (hot and dry / mild /
  rainy) and says so plainly instead of pretending.
- Plant identification from a photo goes to a Cloudflare Worker that calls a Gemini vision model
  and answers only from the site's own list of 12 plants, or says it is not sure. If the route is
  unreachable, or the model is not sure, the site says so and falls back to the list. The Worker
  stores no images; the model provider may use images to improve its own service.

## Running it

Plain HTML, CSS and JavaScript. No framework, no build step, no server.

```
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Files

```
index.html        all five screens
css/styles.css    design tokens and layout (one palette block at the top)
js/data.js        plants, pots, soils, places, cities, model constants, API endpoints
js/model.js       the water balance, the forecast fetch, number formatting
js/i18n.js        every string, Arabic and English
js/app.js         screens, wizard, photo step, savings, saved plants
assets/logo-wide.png, logo-wide-dark.png   the logo, light theme and dark theme
assets/logo-tile.png                      the square mark used as the app icon
assets/icons/                             favicon and app icons
assets/fonts/                             IBM Plex Sans Arabic, self-hosted (SIL OFL)
```

## Credit

Mina Hany — owner and developer. This site is a demo of the idea, not a shipped product.
