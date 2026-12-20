# Bazaar

**A map-first directory of the shops, resellers and suppliers on your street.** Buyers see what
is open right now and what is on offer today. Sellers keep stock, prices and deals current from a
dashboard, or by chatting with a WhatsApp bot.

[**Live app**](https://bazaar-mauve-delta.vercel.app) · [Preview build](https://work-1-lazqqodiucrqnouo.prod-runtime.all-hands.dev) · [Hackathon log](hackathon.md)

<img src="bazaar/docs/img/buyer-explore.jpg" width="300" alt="Bazaar explore feed showing nearby shops, deals and distances">

## What it does

The app opens on a feed of nearby places: a produce hub in Mile 12, a fabric shop in Yaba, a
beauty studio down the road. Every card carries the distance, today's deal and whether the shop
is open. The map tab plots the same shops as pins; the filters cut the list down to open now, on
offer, or saved.

Inside a shop the catalog is grouped by category with price, unit and stock. Sold-out items stay
visible but cannot be ordered. From there a buyer can:

- **Reserve** an item, leaving a name and a number the shop sees on its dashboard.
- **Ask for a quote** on a bulk order and get a price back from the seller.
- **Collect and review** — only a confirmed or completed pickup can leave a rating, so the
  numbers mean something.
- **Get directions**, walking or driving, straight from the shop page.

A seller signs in, links a shop, and gets the week at a glance: requests waiting on an answer,
confirmed value, repeat customers, rating, plus nudges like "6 items have no photo". Requests,
catalog, reviews, customers and deals each have their own screen.

Sellers without a laptop can skip the dashboard entirely: a Mastra agent interviews them on
WhatsApp, reads photos and voice notes, prices the catalog, and mints a claim code so they can
take the shop over on the web later.

## Screenshots

| Explore | Map | Shop catalog | Reserve |
| --- | --- | --- | --- |
| <img src="bazaar/docs/img/buyer-explore.jpg" width="180"> | <img src="bazaar/docs/img/buyer-map.jpg" width="180"> | <img src="bazaar/docs/img/shop-catalog.jpg" width="180"> | <img src="bazaar/docs/img/reserve-sheet.jpg" width="180"> |

| Seller overview | Catalog editor |
| --- | --- |
| <img src="bazaar/docs/img/seller-dashboard.jpg" width="420"> | <img src="bazaar/docs/img/seller-catalog.jpg" width="420"> |

| Requests | Reviews |
| --- | --- |
| <img src="bazaar/docs/img/seller-requests.jpg" width="420"> | <img src="bazaar/docs/img/seller-reviews.jpg" width="420"> |

## How it is built

| Piece | What it does |
| --- | --- |
| [Convex](https://www.convex.dev) | Schema, indexes, full-text search, queries, mutations, HTTP actions, a five-minute deal-expiry cron and file storage |
| TanStack Start + Vite | Server-rendered React 19 frontend, mobile-first, deployed on Vercel |
| [Mastra](https://mastra.ai) | WhatsApp seller agent: interview, photo and voice parsing, catalog writes |
| [AssemblyAI](https://www.assemblyai.com) | Transcribes seller voice notes |
| [Composio](https://composio.dev) | WhatsApp send adapter, off unless a key and connected account are set |
| Better Auth | Google, X and email/password sign-in, JWT for Convex |
| [Sentry](https://sentry.io) | Client error capture behind `VITE_SENTRY_DSN` |

The browser never holds a backend secret. It talks to Convex with a Better Auth JWT, and every
seller mutation checks that the caller owns the shop. The WhatsApp agent reaches the same tables
through an owner-scoped, key-guarded API with a human approval step, so a bot mistake cannot
silently republish a shop.

## Run it

```bash
cd bazaar
npm install
cp .env.example .env      # Convex URLs, Mapbox token, model keys
npm run dev               # http://localhost:8080
```

`npx convex dev` in a second terminal pushes the backend and regenerates `convex/_generated`.
Without a Convex URL the app falls back to bundled sample data, so the buyer side still runs.

Tests: `npm test` (app), `npm run agent:test` (WhatsApp agent), `npm run typecheck`.

## Repository layout

```
bazaar/
  src/        routes and components — feed, map, shop, bookings, seller dashboard
  convex/     schema and functions, deployed separately
  agents/     Mastra WhatsApp seller agent and its tests
  docs/       runbooks, onboarding notes and the screenshots above
  migrations/ SQL for the app database and auth tables
hackathon.md  Build Break build log
```

## Docs

- [bazaar/README.md](bazaar/README.md) — full setup, environment variables and deploy steps
- [WhatsApp agent runbook](bazaar/docs/whatsapp-agent-runbook.md)
- [WhatsApp seller onboarding](bazaar/docs/whatsapp-seller-onboarding.md)

Built for **Build Break** ([buildbreak.sh](https://buildbreak.sh)); the evidence-based build log
lives in [hackathon.md](hackathon.md).
