# Footfall

Check the street before you spend a naira. Footfall scores a business idea against one street on five checks, then says whether it fits and what fits better.

| Check | Question it answers |
| --- | --- |
| Demand | How much of this is bought within a 10-minute walk each week? |
| Spending power | Do homes here spend enough on this category to be regular buyers? |
| Competition | How many of these shops can the street keep profitable, against how many are open? |
| Friction | What do power, flooding, traffic and street dues cost each month? |
| Payback | How long until the cash needed to open (a year's rent upfront included) comes back? |

The five blend into a fit score out of 100. Two deal-breakers cap it: a shop that loses money is never better than *Risky*, and one that takes more than three years to pay back is never a *Strong fit*.

## The flow

1. **What**: pick one or more businesses, or type your own. Nothing is picked for you. Your own is scored like the built-in business it works most like (guessed from its name; you can change it).
2. **Where**: a real map of Lagos. It asks for your location and shows you as a live blue dot; the pin starts where you are and follows you (in steps of 50 m or more) until you tap the map, drag the pin, search, or pick a sample street. The locate button puts the pin back on you. If location is off, nothing is picked until you choose a spot. Location is only tracked while this step is open. The six sample streets are marked, each with a dashed ring showing how far its data reaches (2.5 km). The bottom drawer is draggable (or tap its handle): pull it down to a slim bar with the street and Next to see more map, pull it up to bring the sample streets back.
3. **Cash**: set what you can put in, then check.

A pin inside a ring uses that sample street's data, adjusted for where the pin is. A pin away from the main road gets fewer passers-by and cheaper rent. Nearer to dense streets, it gets more homes (and a few more rivals). Flood zones and jam spots near the pin change its flooding and traffic. The street the map says the pin is on decides whether it is on the main road. A pin outside every ring has no data yet: the card names the nearest sample area and offers to go there.

The report shows the fit score and five check cards. The details button opens the rows behind the card you're on, where each number comes from, your other ideas (ranked by fit score; tap one to see its report), and other ideas and streets to try. "See on map" there opens a full-screen street map with three layers (rivals, buyers, friction) and a sheet you drag or tap between three heights.

## Where the numbers come from

Every check lists its sources under its rows: **OpenStreetMap** (green, live), **your field check** (orange), or **sample** (grey).

| Layer | Source | What it changes |
| --- | --- | --- |
| Rivals | OpenStreetMap, live: shops of the same kind within 800 m | Competition. The map count is used when it's at least the estimate (maps miss informal shops, so a short count never lowers it). Mapped rivals appear by name, at their real places, in the list and on the street map. |
| Money nearby | OpenStreetMap, live: banks, supermarkets, clinics, fuel stations and places to eat within 1 km | Spending power: household spending moves between −10% and +20%. |
| The road | OpenStreetMap, live: the road the spot is on, its class and surface | Demand: on an expressway, 15% fewer passers-by count (many are in vehicles); each bus stop within 400 m adds 5% (up to 4). Friction: an unpaved road adds flooding and delivery delays. |
| Field check | You, on the street: rivals you counted, the rent you were quoted, a note | Replaces the rival count and the rent. Kept on this device only (`localStorage`). |
| Homes, spending, footfall, rent, power, flooding, traffic, dues | Sample data | Everything else. |

The map is read once per spot and kept on the device for a week. It starts as soon as a spot is picked, so it's usually ready by the time you check. The check waits up to 20 seconds; if OpenStreetMap hasn't answered by then, the report shows sample numbers and says so. If the data arrives while you're still on the report, it checks again and tells you.

Not built yet, because they need paid keys or large downloads: Google Places, Foursquare, TomTom traffic, Meta population maps, rent listings, and mobility data.

## Run it

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 -Port 5181
```

Then open http://localhost:5181. Opening `index.html` directly works too. The map needs an internet connection; without one, the Where step falls back to the six sample streets.

The map uses free public services, which are fine for a prototype but not for a launch:

- Map tiles come from OpenStreetMap (darkened in CSS), drawn by [Leaflet](https://leafletjs.com) 1.9.4 from unpkg.
- Place search and street names come from OpenStreetMap's Nominatim, which allows at most one request a second. Each search query, and the position of each dropped pin, is sent to it.
- Live shops, places and roads come from the public Overpass API (overpass-api.de, with overpass.kumi.systems as a mirror). The position of each spot you check is sent to it. When it's busy it turns requests away, so the app retries four more times over about 30 seconds. On a bad day a spot can take a minute or more, or fail; sample data stands in.

A launch needs its own tile, search and Overpass provider (or its own Overpass server), or a paid plan with one.

## Deploy

Live at https://fit-fall-for-business.vercel.app (Vercel project `fit-fall-for-business`).

A static site with no build step: Vercel serves the folder as it is. `vercel.json` adds a few safety headers and allows location access for the "use my location" button. `.vercelignore` keeps local files (`.env*`, `.vercel`, `.claude`, `serve.ps1`) out of uploads.

To deploy from this folder:

```powershell
vercel deploy --prod --scope dasi-michael
```

Once the GitHub repo is connected to the Vercel project, every push to `main` deploys by itself.

On a phone, open the site and choose **Add to Home Screen** (Safari's share menu, or Chrome's menu). It opens full screen like an app, with its own icon (`icons/`, described in `manifest.webmanifest`).

## Files

- `js/data.js`: six Lagos streets and seven kinds of business. **All sample data**, shaped like what the real product would collect, not measured. Each street's position and main-road direction match OpenStreetMap; the rest of its sketch (side roads, areas, landmarks) is made up.
- `js/live.js`: live data from OpenStreetMap around a spot (`FF.live`), and field checks kept on the device (`FF.field`).
- `js/model.js`: the scoring model (`evaluate`, `alternatives`), pins (`nearest`, `pinLocation`) and number formatting. It uses live data and field checks when a spot has them, and lists each check's sources.
- `js/ring.js`: the dot ring (canvas).
- `js/map.js`: the full-screen street map (canvas).
- `js/where.js`: the Where map (Leaflet), place search and street names (Nominatim).
- `js/pull.js`: pull past the end of a page. It stretches and springs back (top and bottom); a long pull from the top reloads the app. Touch only.
- `js/app.js`: the steps, your own businesses, the report, field checks, the map sheet and the check flow.
- `css/app.css`: the design system. Black ground, `#1c1c1e` rows, one warm magenta-to-orange glow on the focused card.
