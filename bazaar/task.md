# Bazaar — build order

Plan for the gaps found in the implementation audit, with your constraints applied: verified-purchase
reviews only, shops private until the company approves them, a trustworthy WhatsApp ↔ dashboard
boundary with a human in the loop for agent changes, real delivery of replies and notifications, and
every screen reading live from Convex.

Ordering rule: foundations first (auth, realtime, moderation), then the four product areas in your
order, then the WhatsApp trust layer and everything built on it.

Legend: `[ ]` todo · `[~]` in progress · `[x]` done

---

## Security model (what can touch what)

| Boundary | Who | Authorised by | Notes |
|---|---|---|---|
| Browser → Convex | buyer, seller | Better Auth JWT (`ctx.auth`) | no shared secret ever ships to the browser |
| Seller mutations | shop owner only | `identity.subject === shop.ownerId` | capability keys retired |
| Mastra → Convex | agent service | `x-agent-key` shared secret | rotate; never in the repo |
| Meta/Composio → Mastra | WhatsApp platform | `X-Hub-Signature-256` HMAC | unsigned traffic refused |
| WhatsApp number → shop | seller | claim code verified in the dashboard | one channel per shop, one shop per number |
| Agent → public data | agent | **proposal approved by the owner** | nothing public changes without a human |

Rules that follow from the table: the agent never receives a `shopId` from a message body (it resolves
`waId → channel → shop`), no public mutation accepts an `ownerId`, and every write that changes
something a buyer can see is either made by the owner or approved by them.

**Fixed today (was live):** `POST /simulate` and `POST /webhooks/whatsapp` on the public agent host
accepted unauthenticated traffic — anyone could drive the agent and create shops. Now: `/simulate` and
`/webhooks/composio` require `x-agent-key` (loopback exempt for the dev harness), the Meta webhook
requires a valid `X-Hub-Signature-256` computed from `WHATSAPP_APP_SECRET`, and the webhook verify
token no longer falls back to a hardcoded default. Verified: unsigned → 401, keyed → 200.

---

## Phase 0 — Auth + realtime foundation (~1.5 days)

Realtime means the browser holds its own Convex connection. A browser connection to a public
deployment needs an identity, otherwise every subscription is the leak already found: an
unauthenticated curl returns 30 customer rows and the `ownerKey` that authorises every seller write.

Starting point: `src/lib/convex.ts` opens an imperative `ConvexClient`, only the map uses `onUpdate`.
The seller dashboard loads once through a TanStack server function and polls every 60 s; buyer pages
read zustand. There is no React provider and no Convex identity.

### Auth (Better Auth → Convex JWT)
- [ ] Better Auth JWT plugin + JWKS (`/api/auth/jwks`); `@convex-dev/better-auth` if the route fights
      TanStack Start's catch-all.
- [ ] `convex/auth.config.ts`: provider domain = app origin, `applicationID: "convex"`.
- [ ] `BETTER_AUTH_URL` must be the public origin or credentialed POSTs answer `403 Invalid origin`.
- [ ] `ConvexProviderWithAuth` in `src/routes/__root.tsx`.
- [ ] Replace `ownerId` args in `convex/seller.ts` with `ctx.auth.getUserIdentity()`; match
      `identity.subject` to `shop.ownerId`.
- [ ] Stop returning `ownerKey`; retire it from mutations. Keep `claimByCode` for linking a WhatsApp
      shop to an account.
- [ ] Gate `bookings:remove` on the owning device or user; rate-limit `bookings:add`.
- [ ] Delete the server-function fallback in `src/lib/seller/server.ts` once proven.

### Realtime
- [ ] `src/lib/convex/hooks.ts`: `useSellerShops`, `useShopCatalog`, `useShopReviews`, `useMyBookings`,
      `useDeals`, `useShopMessages`, `useAgentProposals`.
- [ ] `SellerProvider` swaps its one-shot fetch **and the 60 s poll** for `useQuery(api.seller.mine)`.
- [ ] Seller writes move to `useMutation` on the client so one write updates every open screen.
- [ ] Shop page catalog switches from the `/catalog?slug=` HTTP fetch to `useQuery` (bot keeps HTTP).
- [ ] Optimistic updates for confirm/decline, review submit, approve proposal, sold-out toggle.
- [ ] Remove the polling interval and the "Refresh" button.

### Acceptance
- [ ] Two browsers: confirm in one, the other updates in under a second.
- [ ] A price edit reaches the buyer's shop page with no reload.
- [ ] `POST /api/query {"path":"seller:mine"}` without a token fails.

---

## Phase 1 — Shop moderation: pending → approved (~0.5 day)

```ts
shops: + status: pending | approved | rejected | suspended   // default pending
       + submittedAt, reviewedAt, reviewedBy, rejectionReason

moderationEvents: { shopId, action, byEmail, at, reason? }
```
- [x] `seller.create` and the bot's `shop.publish` write `pending`.
- [x] Public surfaces filter to `approved`: `shops.list`, `shops.search`, `/catalog`, deals feed,
      shop page by slug.
- [x] `seller.mine` returns every status so the owner can edit a pending shop.
- [x] `moderation.queue` / `moderation.decide` — admin by `ADMIN_EMAILS`, writes audit rows.
- [x] Seller banner by status; owner-only preview of a pending shop, 404 for everyone else.
- [x] `/admin/shops`: queue, detail (photos, catalog, transcript), approve/reject with a reason.
- [x] Bot says "in review, we'll message you when it's live" instead of "you're live".
- [x] Backfill existing shops → `approved`.

**Done when:** a new shop is invisible publicly until approved, and approval appears everywhere
without a reload.

---

## Phase 2 — Ratings and reviews, verified purchases only (your item 1)

```ts
reviews: { shopId, bookingId (required), deviceId, buyerId?, authorName, rating 1..5,
           text?, createdAt, status: published | hidden }
```
`shops.rating` / `shops.reviews` become denormalised caches written only by
`recomputeShopRating(ctx, shopId)`.

- [ ] `reviews.add` rejects unless the booking exists, belongs to that shop, and is `confirmed` or
      `completed`; one review per booking; integer 1–5; text ≤ 500.
- [ ] `reviews.forShop` (summary + distribution + items), `reviews.mine`, `reviews.setVisibility`,
      `reviews.remove`; all recompute.
- [ ] **No rating is shown anywhere until a shop has a published review** — shop page, map card,
      dashboard. New shops read "New on Bazaar". Seed shops get seeded review rows so their averages
      agree with their counts.
- [ ] "Leave a review" only on a confirmed/completed booking from this device.
- [ ] Dashboard: Rating KPI, review events in the feed, "No reviews yet" attention item.
- [ ] `/seller/reviews`: list, hide/unhide.

**Done when:** posting a review moves the average on map, shop page and dashboard within a second,
and a review without a confirmed booking is rejected server-side.

---

## Phase 3 — Bookings and quotes end to end (your item 2)

```ts
bookings: + status: pending | confirmed | declined | completed | cancelled | expired
          + quoteAmount / quoteNote / quoteAt, declineReason,
          + confirmedAt / completedAt / cancelledAt, buyerId
```
- [ ] `bookings.list` by `deviceId` or `buyerId`, merged, with shop name and slug.
- [ ] `bookings.cancel`, `bookings.acceptQuote` (price locked), `bookings.claimDevice` on sign-in.
- [ ] `seller.setRequestStatus` (confirm/decline with reason/complete, timestamps) and
      `seller.quote` (price + note, stays pending until accepted).
- [ ] Buyer `/bookings`: live list, status chips, **the seller's reply and the quote**, accept/decline,
      cancel, link to shop.
- [ ] Seller `/seller/requests`: tabs Pending · Quotes · Confirmed · Completed · Declined; quote
      composer; decline reason; "Mark picked up".
- [ ] Dashboard counts only `pending` as waiting; completed value tracked separately.
- [ ] WhatsApp delivery of these updates lands in Phase 8; the in-app view is live immediately.

**Done when:** seller confirms → buyer's page updates live; quote → accept → confirmed at that price;
buyer cancels → gone from the seller's pending tab, live.

---

## Phase 4 — Catalog worth managing (your item 3)

```ts
catalogItems: + category, description, stock (null = untracked), imageId, sortOrder
```
- [ ] Extend `seller.upsertCatalogItem`; `stock <= 0` forces `available: false`.
- [ ] `catalog.attachImage`, `catalog.reorder`, `catalog.forShop` (realtime); `/catalog?slug=` keeps
      its shape for the bot.
- [ ] Bot parity: `catalog.upsert` accepts category, stock and a photo.
- [ ] Seller catalog: cards with photo, category, stock stepper, inline price, sold-out toggle,
      category filter, bulk price change, CSV export.
- [ ] Shop page: grid grouped by category, photo, price + unit, stock badge, quantity stepper,
      in-shop search.
- [ ] Attention item: "3 items have no photo".

**Done when:** item photos render on the shop page and map card, stock 0 blocks reserving, and a
bot-created item looks identical to a dashboard one.

---

## Phase 5 — Deals per item (your item 4)

```ts
deals: + scope: shop | items, itemIds?, minQty?, redemptionLimit?, redeemed
```
- [ ] `seller.publishDeal` accepts scope, items, minQty, limit, `startsAt` (schedule).
- [ ] `deals.effectivePrice(itemId)` used by the shop page **and** the reservation so displayed and
      charged prices agree.
- [ ] On confirm, increment `redeemed`; auto-end at the limit; cron expires by time and limit.
- [ ] Seller deals page: item multi-select, live discounted-price preview, redemption counter,
      "start in…".
- [ ] Shop page: struck-through original price on affected items only, badge, countdown.
- [ ] Deals feed shows the item name for item-level deals.

**Done when:** an item deal changes only its items, shop-wide deals still work, and a limited deal
closes itself.

---

## Phase 6 — WhatsApp trust boundary (~1 day)

Ties a seller's WhatsApp to their dashboard account and shop, and makes every agent write traceable.
Without this, the dashboard cannot trust what the bot says or does.

### Identity binding
- [ ] `sellerChannels` unique on `waId` and on `shopId`: one number per shop, one shop per number.
- [ ] Claim flow: dashboard mints a 6-character code (15-minute TTL, single use) → seller sends it
      from their WhatsApp → agent verifies → channel bound, `verifiedAt` stamped, audit row written.
- [ ] Re-binding, unlinking or transferring a number requires the owner signed in (password
      re-entry) or an admin. Never possible from a WhatsApp message alone.
- [ ] Dashboard shows "Linked to +234 ••• 5567, verified 2 Mar" with an unlink action.

### Scoping and replay
- [ ] The agent resolves `waId → channel → shopId` on every write and ignores any shop id in the
      message body.
- [ ] `waMessages.waMessageId` gets a unique index; duplicate deliveries are dropped (the in-memory
      `seen` set dies on restart).
- [ ] Per-number rate limits (messages/minute, writes/day) and per-shop write caps.
- [ ] Media: mime allowlist, size cap, stored against the shop in `mediaAssets`.
- [ ] `agentAudit` rows for every agent write: `{ waId, shopId, messageId, action, before, after, at,
      appliedBy: agent | owner }`.
- [ ] Rotate `BAZAAR_AGENT_KEY`; support two live keys during rotation.

### Acceptance
- [ ] A number cannot read or write another shop's data, even with a hand-crafted payload.
- [ ] Replaying a captured webhook body is rejected or ignored.
- [ ] Unlinking a number from the dashboard immediately stops agent writes for that shop.
- [ ] Every agent change is visible in the audit trail with the message that caused it.

---

## Phase 7 — Human in the loop for Mastra (~1 day)

The agent proposes; the owner disposes. Nothing that a buyer can see changes without approval.

```ts
agentProposals: { shopId, waId, messageId, kind: shop.patch | catalog.add | catalog.price |
                  catalog.remove | deal.publish | hours.set,
                  payload, status: proposed | approved | rejected | expired,
                  createdAt, expiresAt, decidedBy?, decidedAt?, reason? }
```
- [ ] The agent writes proposals instead of live rows for anything public. Approval applies through
      the same seller mutations, so validation and audit stay in one place.
- [ ] Per-shop policy: `autoApplyCatalogAdd` (default off) lets low-risk additions skip the queue;
      prices, deletions, deals and shop details always need a human.
- [ ] Dashboard: "Needs your approval" card on the overview, sidebar badge, and proposal cards inline
      in the WhatsApp thread — approve, edit then approve, or reject with a reason.
- [ ] Realtime: a proposal appears within a second of the seller's message; approving updates the
      public shop page immediately.
- [ ] Proposals expire after 7 days and are deduplicated per message.
- [ ] The bot replies "Queued 3 items for your approval — open your dashboard" and names what it
      queued.
- [ ] Approving from the dashboard sends a WhatsApp confirmation back to the seller (Phase 8).

### Acceptance
- [ ] A photo sent on WhatsApp produces proposals, not live items.
- [ ] Rejecting leaves the catalog untouched; approving applies exactly the proposed change.
- [ ] The seller can see, for any catalog row, which message created it.

---

## Phase 8 — Real delivery: replies and notifications (~1 day)

```ts
outboundMessages: { shopId, bookingId?, toWaId, kind: reply | notification | quote,
                    body, status: queued | sent | failed, provider, attempts,
                    lastError?, createdAt, sentAt? }
```
- [ ] Seller reply and quote are queued and sent **through the agent's channel**, then recorded in
      `waMessages` as outbound and linked to the booking. The buyer sees the same text in `/bookings`
      (realtime) whether or not WhatsApp is configured.
- [ ] Seller notifications: new request, new review, quote accepted, shop approved or rejected.
- [ ] Buyer notifications: confirmed, declined, reply, quote, "ready for pickup".
- [ ] Delivery states with retries and backoff, dead-letter after N attempts, failures surfaced in the
      dashboard ("message not delivered — the number may be wrong").
- [ ] Quiet hours and a digest for busy shops (batch more than N requests per hour).
- [ ] Idempotency key per event so a retry cannot double-send.
- [ ] Blocked on credentials: `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`, or a Composio connected
      account. `channelMode()` is `console` today — messages are logged, not delivered.

**Done when:** a real WhatsApp message reaches a test number in both directions, and a failed send is
visible and retryable in the dashboard.

---

## Phase 9 — WhatsApp inbox in the dashboard (~0.5 day)

`waMessages`, `mediaAssets` and `onboardingSessions` are written by the agent and never read today.

- [ ] `/seller/messages`: live thread per shop, media gallery, proposal cards inline, search, and a
      "linked to request #…" chip where a message produced a booking.
- [ ] Composer that sends as the seller through the channel (human messages skip the approval queue).
- [ ] Onboarding timeline: what the bot asked, what the seller sent, what was created.
- [ ] Unread state shared with the sidebar badge.

**Done when:** a seller can reconstruct "why is this item in my catalog" from the dashboard alone.

---

## Phase 10 — Account and shop settings (~0.5 day)

- [ ] Account: name, password, delete account, sign out everywhere.
- [ ] Photo validation (type, ≤ 5 MB) client and server.
- [ ] Change a shop's WhatsApp number (re-verify through the bot).
- [ ] Trading hours per day.

---

## Phase 11 — Analytics correctness and depth (~0.5 day)

- [ ] Bucket days in `Africa/Lagos` (UTC today, so 00:00–01:00 lands on the previous day).
- [ ] Period selector (7/14/30) and a real month-over-month delta.
- [ ] Views/impressions and saves; today "analytics" is booking-only.
- [ ] Funnel: viewed → requested → confirmed → completed.

---

## Phase 12 — Discovery (~0.5 day)

- [ ] Server-side search using `shops:search`, approved shops only.
- [ ] Item-level search across shops; category pages; distance sort.

---

## Phase 13 — Quality net

- [ ] `convex-test`: review gating, moderation transitions, booking statuses, deal pricing, stock,
      proposal approval, channel binding.
- [ ] Playwright E2E for seller and buyer flows in CI.
- [ ] Agent tests: signature verification, replay rejection, cross-shop scoping.
- [ ] Seed shops marked `source: "seed"`, excluded from "real" metrics; `convex/demo.ts` gated by env.

---

## Decisions needed

Resolved:

- **Who can review** — verified purchases only, enforced in the mutation.
- **Ratings without reviews** — never shown; "New on Bazaar" instead.
- **Agent autonomy** — proposals by default, with an opt-in for additive catalog changes.

Open:

1. **Who approves shops?** Recommendation: `ADMIN_EMAILS` env var, an `admins` table later.
2. **Do edits to an approved shop need re-review?** Recommendation: only name, category and photos
   send it back to `pending`.
3. **What does a buyer see for a pending shop?** Recommendation: 404, owner-only preview.
4. **Do deals stack?** Recommendation: item deal wins, no stacking.
5. **Does confirming a booking decrement stock?** Recommendation: yes in Phase 4, with an undo.
6. **Quiet hours default?** Recommendation: 21:00–07:00 Africa/Lagos, digest on request.

---

## Sequencing and rough effort

| Phase | Work | Effort |
|---|---|---|
| 0 | Auth (Better Auth JWT) + realtime client | ~1.5 days |
| 1 | Moderation queue and public filtering | ~0.5 day |
| 2 | Reviews, verified purchase only | ~1 day |
| 3 | Bookings and quotes | ~1 day |
| 4 | Catalog | ~1 day |
| 5 | Per-item deals | ~1 day |
| 6 | WhatsApp trust boundary | ~1 day |
| 7 | Human in the loop for Mastra | ~1 day |
| 8 | Real delivery: replies + notifications | ~1 day + credentials |
| 9 | WhatsApp inbox | ~0.5 day |
| 10 | Account/settings | ~0.5 day |
| 11 | Analytics | ~0.5 day |
| 12 | Discovery | ~0.5 day |
| 13 | Tests and CI | ongoing |

Every phase ends with the same gate: `npx tsc --noEmit`, `npm test`, `npm run lint`,
`npx convex deploy --yes`, a browser pass with the console checked, a two-window realtime check, and
an unauthenticated curl against whatever the phase just exposed.
