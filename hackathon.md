# Hackathon log

- **Project:** Bazaar
- **Event:** Build Break
- **What it does:** Map-first directory of local shops, resellers, suppliers and distributors with live deals, walking or driving directions, and reservations or quote requests.
- **Live app:** https://bazaar-mauve-delta.vercel.app
- **Repo:** https://github.com/uuzor/mclane
- **Frontend:** Vercel
- **Convex deployment:** https://helpful-nightingale-562.convex.cloud
- **Components:** none
- **Partner stack:** convex, composio, mastra, assemblyai, sentry
- **Convex features:** schema, indexes, full-text search, queries, mutations, HTTP actions, crons, file storage
- **Auth:** Better Auth
- **AI models:** deepseek/deepseek-v4.1-flash-1214-free (agent replies via TokenRouter), gemini-flash-latest (photo and video extraction)
- **Started:** 2026-12-20T00:55:28Z
- **Last updated:** 2026-12-20T21:35:00Z

## Partner evidence

- **Convex:** schema, indexes, name search, queries, mutations, a five-minute cron that expires finished deals, the `/deals` and `/agent` HTTP actions, photo storage, and an admin review queue with an audit table (`bazaar/convex/schema.ts`, `bazaar/convex/crons.ts`, `bazaar/convex/http.ts`, `bazaar/convex/files.ts`, `bazaar/convex/moderation.ts`)
- **Composio:** WhatsApp send adapter, chosen only when the key and a connected account are set; otherwise the agent writes to the console (`bazaar/agents/src/channel.js`)
- **Mastra:** the seller agent's runtime and the per-message workflow (`bazaar/agents/src/index.js`, `bazaar/agents/src/workflow.js`, `bazaar/agents/package.json`)
- **AssemblyAI:** voice-note transcription for sellers who speak instead of typing (`bazaar/agents/src/audio.js`)
- **Sentry:** client error capture behind `VITE_SENTRY_DSN` (`bazaar/src/lib/observability.ts`, `bazaar/package.json`)

## Log

### 2026-12-20 - b2ed421
Imported the prototypes: `bazaar.zip` and `grok-workspace-1.zip` plus a stub README, so this commit carries no application source yet (`README.md`, `bazaar.zip`, `grok-workspace-1.zip`). Shallow clone: this is the oldest commit here, not necessarily the project's first.

### 2026-12-20 - working tree
Unpacked both prototypes and ran them from the OpenHands runtime preview. Bazaar is the app going forward; the LANE prototype supplied the mobile shell pattern and is now removed so the repo holds one app.

Mobile shell: fixed bottom nav with Explore, Deals, Map, Saved and Bookings. Explore is an auto-advancing hero carousel over the shop list, Deals lists live discounts with countdowns, Saved lists bookmarked shops, and only the Map tab renders the map. Desktop keeps the full map with the 400px list panel (`bazaar/src/components/mobile-nav.tsx`, `bazaar/src/components/mobile-feed.tsx`, `bazaar/src/routes/index.tsx`, `bazaar/src/routes/bookings.tsx`).

Map: fixed the bazaar map container collapsing to zero height and pointed the basemap at a working Mapbox token; pins with deal badges, walking and driving directions, and geolocation all work (`bazaar/src/components/shop-map-canvas.tsx`, `bazaar/src/lib/hooks.ts`, `bazaar/src/lib/mapbox.ts`).

Data stays on the device: saved shops, bookings and user-posted deals in zustand stores, over a seeded catalog of ten Lagos places (`bazaar/src/lib/stores.ts`, `bazaar/src/data/catalog.ts`, `bazaar/src/components/post-deal.tsx`). `npm run typecheck` and `npm run build` pass; the build targets the Vercel preset (`bazaar/vite.config.ts`, `bazaar/vercel.json`).

### 2026-12-20 - working tree, Convex backend
Added the Convex backend: shops, deals, bookings and saves tables with indexes and name search, `shops.post` publishing a shop with its first deal, `deals.expire` on a five-minute cron so finished promos leave the map, a keyed `/deals` HTTP action for external posts, and an upload URL for shop photos (`bazaar/convex/schema.ts`, `bazaar/convex/shops.ts`, `bazaar/convex/deals.ts`, `bazaar/convex/crons.ts`, `bazaar/convex/http.ts`, `bazaar/convex/files.ts`).

The client subscribes to the live shop feed and mirrors posted deals, saves and bookings only when `VITE_CONVEX_URL` is set; an empty deployment seeds itself from the bundled catalog, and with no URL the app keeps its local store (`bazaar/src/lib/convex.ts`, `bazaar/src/lib/stores.ts`). Not deployed yet: `npx convex dev` generates `convex/_generated` and pushes, so the Convex path has not run against a live deployment.

Added Sentry error tracking behind `VITE_SENTRY_DSN`, including the directions fallback (`bazaar/src/lib/observability.ts`, `bazaar/src/routes/__root.tsx`, `bazaar/src/components/shop-map-canvas.tsx`). Typecheck, lint and build pass; the app still renders ten places with no console errors.

### 2026-12-20 - accounts and the seller dashboard

Turned sign-in on and made the shop side real. Better Auth now serves `/api/auth/$` with Google, X and email/password, `/login` renders the form plus the broker buttons, and `AccountChip` sits in both headers with a link into the dashboard (`bazaar/src/lib/auth/email-password.ts`, `bazaar/src/routes/login.tsx`, `bazaar/src/components/account-chip.tsx`).

`/seller` is the seller dashboard: add a shop, publish and end deals, confirm or decline reservations, quote back on requests, upload a shop photo, edit details, close a shop, and claim shops posted from this device before signing in (`bazaar/src/routes/seller.tsx`, `bazaar/src/lib/seller/server.ts`, `bazaar/convex/seller.ts`, `bazaar/convex/schema.ts`). Writes are owner-scoped: every mutation checks the shop's `ownerKey`, which only `seller:mine` returns for that signed-in user, and `shops.ownerId` plus `by_ownerId` index the account. New shops land at their city's centre with a small jitter so they appear on the map immediately.

Convex is deployed to `helpful-nightingale-562` (schema validation and indexes pushed, functions live at `https://helpful-nightingale-562.convex.cloud`). Verified end to end: sign-up, add shop, publish a deal, see it on the map, and the shop list went 10 → 11 places in Lagos; the backend create/publish/expire/remove path was exercised directly over the Convex HTTP API. `npm test` 256 passing, `npm run build` and `npm run lint` clean (warnings only).

Brand: regenerated the 1200×630 card, declared `"card": "custom"`, and made the smoke's brand check read the app root. The remaining "game/canvas" brand warnings are a false positive from the Mapbox canvas — Bazaar is a map directory, so `x:game` and the X banner stay out.

### 2026-12-20 — the shop onboards itself over WhatsApp

Built the seller agent end to end. `bazaar/agents/` is a Mastra service on :12001: a
`load-context → decide → apply-and-reply` workflow per inbound message, TokenRouter for
the model, Gemini for photos and video, AssemblyAI for voice notes, and an outbound
adapter that speaks Meta Cloud API, Composio, or just the console when neither is
configured. Convex gained `sellerChannels`, `onboardingSessions`, `waMessages`,
`mediaAssets` and `catalogItems`, plus a key-guarded `/agent` RPC and a public
`/catalog` read.

The interview is a fixed script with strict parsers (`agents/src/registration.js`), so
"8am to 7pm", "2", and "rice 4500, beans 3200" all land as typed data without a model
call; the model only extracts items from free text and catches unusual commands. Every
inbound message is deduped on WhatsApp's message id, and nothing publishes until the
seller replies PUBLISH.

Verified against the live deployment: a fresh number registered "Nkechi Fresh Produce"
(grocery, Yaba, 7am–8pm) with four priced items, published, then repriced pepper over
WhatsApp; `https://helpful-nightingale-562.convex.site/catalog?slug=nkechi-fresh-produce`
returns the four prices and `/shop/nkechi-fresh-produce` now renders them under "Prices
updated by the shop on WhatsApp". A generated price-list photo went through Gemini and
came back as rice 45000 / beans 32000 / plantain 1200 / pepper 300 — the exact numbers on
the sign. AssemblyAI transcribed a 4.5 MB audio file cleanly. 9 parser tests, plus the
existing 197 + 59, pass; typecheck, lint and build are clean.

Blocked on credentials, not code: the Composio key returns 401 and there is no Meta
WhatsApp Business number yet, so outbound is in console mode and the Meta media download
path is written but unexercised.

### 2026-12-20 — the seller dashboard catches up with the bot

The dashboard was a deals-and-requests console with no catalog, so a seller who registered
over WhatsApp could not see or fix a price on the web. It now has a catalog panel: every
item with its price, unit, origin ("from a photo", "typed") and a sold-out toggle, all
writing the same `catalogItems` rows the agent writes. Verified in the browser: sign up,
claim a WhatsApp shop, reprice ankara from ₦8,500 to ₦9,000, mark lace sold out, add ginger
at ₦1,500 per kg — every change survived a reload and showed up on the public shop page.

Shops the bot creates belong to a phone number, not an account, so the bot now mints a
six-character claim code at publish time and the dashboard takes it ("Registered on
WhatsApp? Link with code"). Claiming sets `ownerId` and mints the `ownerKey` that guards
every seller mutation.

Separated the two surfaces properly: `/seller` keeps its own header with a SELLER badge and
a Map link (the old "Back to the map" link was hidden on phones), shows a summary strip
(shops, pending requests, items, sold out), links each shop to its public page, and demotes
the device-claim and claim-code affordances once the seller already has shops. Mobile and
desktop both checked; typecheck, lint, 197 + 59 tests and the build are clean.

### 2026-12-20 - 704b52c
Bookings, quotes and reviews shipped as one flow: a reservation sheet, a quote the seller answers from the dashboard, and reviews that only a confirmed or completed booking can leave, with the seller able to hide an abusive one. Catalog items gained photos, categories and stock, so sold-out items stay visible but cannot be ordered. The map now probes one Mapbox tile and falls back to a keyless basemap when the token is scoped to another host (`bazaar/src/routes/shop.$id.tsx`, `bazaar/src/routes/bookings.tsx`, `bazaar/convex/bookings.ts`, `bazaar/convex/reviews.ts`, `bazaar/src/lib/mapbox.ts`).

### 2026-12-20 - 2e07200
Deployed the app to production on Vercel at https://bazaar-mauve-delta.vercel.app against the live Convex deployment, and rebuilt the README around eight screenshots taken from the buyer feed and a signed-in seller session. Two problems only appeared outside dev: `vercel.json` installed with `--omit=dev` and dropped vite, and the preview auth allowlist did not cover the runtime host, so email sign-in failed with "Invalid origin" (`bazaar/vercel.json`, `bazaar/src/lib/auth/preview.ts`, `bazaar/README.md`, `bazaar/docs/img/`).

Seller sign-in on Vercel still needs `DATABASE_URL`, because the embedded PGlite is created per serverless instance; the buyer side reads Convex and works as deployed.

### 2026-12-20 — shops go through review before they reach the map

A shop used to appear the moment it was created, which made the map a spam surface: anyone could
add a listing from the dashboard or over WhatsApp and buyers would see it instantly. Shops now carry
a status (`pending | approved | rejected | suspended`) and start `pending`. Public reads gate on it:
`shops.list`, `shops.search`, `catalog.forShop`, the `/catalog` HTTP action and the deals query all
drop anything not approved, while `shops.bySlug` lets the owner preview their own shop and returns
nothing to everyone else. The bot no longer says "you're live" — it says the shop is submitted, that
a reviewer looks the same day, and that the seller can keep adding items meanwhile.

Reviewers are emails in `ADMIN_EMAILS` on the Convex deployment. `/admin/shops` is the queue: a
count of waiting shops, a detail pane with the address, hours, catalog and WhatsApp thread, and
approve / reject / suspend. Rejecting requires a reason, and the seller sees it in a banner on their
dashboard. Every action writes a `moderationEvents` row, listed under "Recent decisions" with the
reviewer's email. The 25 shops that already existed were backfilled to `approved` so nothing vanished
from the map.

Verified end to end in the browser on the preview host: signed in as the demo seller, added a shop,
saw the "in review" banner and the preview link, watched it stay out of `shops:list` and return
`null` from `shops:bySlug` for a signed-out caller while `/catalog` answered 404, then approved it as
an admin and saw it appear in the feed and answer 200. Typecheck, lint, 198 + 59 tests and the build
are clean (`bazaar/convex/lib/moderation.ts`, `bazaar/convex/moderation.ts`,
`bazaar/src/routes/admin.shops.tsx`).

### 2026-12-20 — the wide screen earns its room

On a laptop the map was a 400px list with the rest of the window given to tiles, and opening a shop
threw you onto a separate page with a single narrow column down the middle. Both are fixed. Clicking
a shop on a large screen now opens a second slim column beside the list — cover photo, name, rating,
open hours, the best live deal, the blurb, Directions and Save, then the first four catalog items
with prices and an "Open full page" link for the rest. The map pans so the pin lands in the space
that is left rather than under the panels, and Escape or the X closes it. Phones are untouched:
tapping a shop still opens the page.

That page now uses its width too: the photo, name, hours, address, WhatsApp and the action buttons
sit in a sticky card on the left, and the search, category groups and item tiles fill a wide column
on the right at three tiles across. `/bookings` follows the same shape, with one compact row per
request beside the selected request's quote, reply and review actions instead of a stack of full
cards.

Checked at 1920 wide in the browser and at 390×844 through Playwright: the panel opens from a card,
the map keeps the pin visible, "Open full page" lands on the two-column shop page, and no page
scrolls sideways. Typecheck, lint, 197 + 66 tests and the build are clean (`bazaar/src/components/shop-panel.tsx`,
`bazaar/src/routes/index.tsx`, `bazaar/src/routes/shop.$id.tsx`, `bazaar/src/routes/bookings.tsx`).
