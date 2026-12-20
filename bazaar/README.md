# Bazaar

Bazaar is a map-first directory of the shops, resellers and suppliers near you. Buyers see
what is open right now and what is on offer today. Sellers keep their stock, prices and deals
up to date from a dashboard, or straight from WhatsApp.

**[Live demo](https://bazaar-mauve-delta.vercel.app)** ·
**[Preview build](https://work-1-lazqqodiucrqnouo.prod-runtime.all-hands.dev/)**

<img src="docs/img/buyer-explore.jpg" width="300" alt="Bazaar explore feed on a phone">

## What you can do

A buyer opens the app and lands on a feed of nearby places: a produce hub in Mile 12, a fabric
shop in Yaba, a beauty studio down the road. Each card shows the distance, today's deal and
whether the shop is open. The map tab plots the same shops as pins, and the filters narrow the
list to what is open now, what is on offer, or what you saved.

Inside a shop, the catalog is grouped by category and shows price, unit and how much is left.
Sold-out items stay visible but cannot be ordered. From there you can:

- **Reserve an item.** Pick a quantity, leave a name and a phone number, and the shop sees the
  request on its dashboard.
- **Ask for a quote.** For bulk orders, say what you need and the shop replies with a price.
- **Collect and review.** Once the shop marks a pickup complete, you can rate the purchase.
  Reviews only come from confirmed pickups, so the ratings mean something.
- **Get directions.** Walking or driving, straight from the shop page.

A seller signs in, links a shop (or registers one by chatting with the WhatsApp bot), and gets
an overview: requests waiting for an answer, confirmed value this week, repeat customers,
rating, and nudges such as "6 items have no photo". Requests, catalog, reviews, customers and
deals each have their own page.

## Screenshots

| Explore | Map | Shop catalog | Reserve |
| --- | --- | --- | --- |
| <img src="docs/img/buyer-explore.jpg" width="200"> | <img src="docs/img/buyer-map.jpg" width="200"> | <img src="docs/img/shop-catalog.jpg" width="200"> | <img src="docs/img/reserve-sheet.jpg" width="200"> |

| Seller overview | Catalog editor |
| --- | --- |
| <img src="docs/img/seller-dashboard.jpg" width="420"> | <img src="docs/img/seller-catalog.jpg" width="420"> |

| Requests | Reviews |
| --- | --- |
| <img src="docs/img/seller-requests.jpg" width="420"> | <img src="docs/img/seller-reviews.jpg" width="420"> |

## How it is put together

| Layer | What it does | Where |
| --- | --- | --- |
| App | TanStack Start + Vite, React 19, Tailwind. Server-rendered pages, mobile-first layout. | `src/` |
| Backend | Convex: schema, indexes, full-text search, queries, mutations, actions, crons, file storage. | `convex/` |
| Auth | Better Auth with Google, X and email/password. Sessions live in the app database. | `src/lib/auth/` |
| WhatsApp agent | Mastra agent that interviews a seller, reads photos and voice notes, and writes the catalog. | `agents/` |

The browser never holds a backend secret. It talks to Convex with a Better Auth JWT, and every
seller mutation checks that the caller owns the shop. The WhatsApp agent reaches the same
tables through an owner-scoped API with a human approval step, so a bot mistake cannot silently
republish a shop.

Shops stay private until they are approved, and the map falls back to a keyless tile set when
the Mapbox token cannot serve vector tiles.

## Run it locally

You need Node 20 or newer.

```bash
npm install
cp .env.example .env        # then fill in the values below
npm run dev                 # http://localhost:8080
```

Point the app at a Convex deployment with `npx convex dev` in a second terminal. Without it the
app still runs, but it reads the bundled sample data instead of live tables.

### Environment variables

| Variable | Used for |
| --- | --- |
| `VITE_CONVEX_URL` | Convex client URL, for example `https://your-deployment.convex.cloud` |
| `VITE_CONVEX_SITE_URL` | Convex HTTP actions URL, `https://your-deployment.convex.site` |
| `CONVEX_SITE_URL` | Same site URL, read on the server |
| `CONVEX_DEPLOY_KEY` | Deploy key, only needed for `npx convex deploy` |
| `VITE_MAPBOX_TOKEN` | Map tiles. Without it the map uses the keyless fallback style |
| `BETTER_AUTH_URL` | Public origin of a deployed app, so sign-in accepts its own host |
| `DATABASE_URL` | Postgres for auth sessions. Falls back to embedded PGLite |
| `ADMIN_EMAILS` | Comma-separated emails allowed into `/admin/shops`. Convex deployment variable |
| `GEMINI_API_KEY`, `TOKENROUTER_API_KEY`, `ASSEMBLYAI_API_KEY`, `COMPOSIO_API_KEY` | WhatsApp agent models, transcription and WhatsApp transport |

### Demo shop

Sign in with `adeola@bazaar.test` / `bazaar-test-123` to see the seller side. The shop is
`/shop/adeola-fabrics`; the buyer side needs no account.

### Shop review

Every shop starts as `pending` and is invisible on the map, in search, on its page and in
`/catalog` until an admin approves it. The seller still sees it, with an "in review" banner and a
preview link, and the bot says the shop is submitted rather than live.

Set the reviewers on the Convex deployment, then open `/admin/shops` while signed in as one of
them:

```bash
npx convex env set ADMIN_EMAILS "you@example.com,teammate@example.com"
```

The queue shows waiting shops with their photos, catalog, address and WhatsApp thread. Approving
publishes the shop everywhere at once; rejecting needs a reason, which the seller sees on their
dashboard. Every decision is written to `moderationEvents` and listed under "Recent decisions".

Accounts live in the app database. On a single server (local dev, the preview host) the embedded
PGlite instance is enough. On serverless hosting each instance starts with its own empty database, so
seller sign-in needs a real Postgres behind `DATABASE_URL` — without it the buyer side works and
sign-in silently fails.

## Deploy

Backend, from the project root:

```bash
npx convex deploy          # reads CONVEX_DEPLOY_KEY
```

Frontend on Vercel: import the repository, keep the default build command, and set
`VITE_CONVEX_URL`, `VITE_CONVEX_SITE_URL`, `CONVEX_SITE_URL`, `VITE_MAPBOX_TOKEN`,
`BETTER_AUTH_URL` (the production URL) and `DATABASE_URL` in the project settings. Vite bakes
`VITE_*` values in at build time, so change them before you build.

From a terminal, with `VERCEL_TOKEN` in `.env`:

```bash
npm run build                                  # emits .vercel/output
npx vercel link --yes --project bazaar
npx vercel deploy --prebuilt --prod --yes
```

## Tests

```bash
npm test          # app, 198 tests
npm run agent:test  # WhatsApp agent, 59 tests
npm run typecheck
```

## Layout

```
src/routes/       pages: feed, map, shop, bookings, seller dashboard, admin review
src/components/   UI, map canvas, cards, sheets
src/lib/          data layer, Convex client, auth, mapbox resolution
convex/           schema and functions, deployed separately
agents/           Mastra WhatsApp agent and its tests
migrations/       SQL for the app database and auth tables
docs/             WhatsApp runbook, seller onboarding, screenshots
```

More detail on the bot lives in [docs/whatsapp-agent-runbook.md](docs/whatsapp-agent-runbook.md)
and [docs/whatsapp-seller-onboarding.md](docs/whatsapp-seller-onboarding.md).
