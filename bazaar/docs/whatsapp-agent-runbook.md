# WhatsApp seller agent — runbook

The service lives in `agents/` and is a separate Node process (Mastra workflows +
TokenRouter model + Gemini + AssemblyAI). Convex is the system of record; the app
reads it through `/catalog` and `shops:list`.

## Run it

```bash
npm run agent:start                 # node agents/server.js  → :12001
npm run agent:test                  # parser unit tests
npm run agent:sim -- --wa 23480... --script register   # scripted interview
npm run agent:sim -- --wa 23480... --say "change rice to 4700"
```

`agents/server.js` reads `../.env` on boot, so the same keys serve the app and the agent.

## Endpoints (`:12001`)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | model id + outbound channel mode |
| POST | `/simulate` | `{ waId, text, type?, mediaUrl?/mediaBase64?, mime?, lat?, lng? }` → replies. Needs `x-agent-key: $BAZAAR_AGENT_KEY` |
| POST | `/webhooks/whatsapp` | Meta Cloud API ingress. Needs a valid `X-Hub-Signature-256` built from `WHATSAPP_APP_SECRET`; unsigned bodies are refused |
| GET | `/webhooks/whatsapp` | Meta webhook verification handshake |
| POST | `/webhooks/composio` | Composio trigger ingress. Needs `x-agent-key` |

## Outbound channel

Chosen automatically, in this order:

1. **graph** — `WHATSAPP_PHONE_NUMBER_ID` + `WHATSAPP_TOKEN` (Meta Cloud API, v21.0)
2. **composio** — `COMPOSIO_API_KEY` + `COMPOSIO_WHATSAPP_CONNECTED_ACCOUNT_ID`
3. **console** — dev fallback; replies are logged, not sent

`GET /health` reports which one is active.

## Environment

| Key | Notes |
| --- | --- |
| `TOKENROUTER_API_KEY` / `TOKENROUTER_BASE_URL` / `TOKENROUTER_MODEL` | OpenAI-compatible; default model `deepseek/deepseek-v4.1-flash-1214-free` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | default `gemini-flash-latest` (`gemini-2.5-flash` is closed to new keys) |
| `ASSEMBLYAI_API_KEY` | voice notes |
| `COMPOSIO_API_KEY` | needs a valid `ck_…` key plus a connected WhatsApp Business account |
| `BAZAAR_AGENT_KEY` | shared secret for `/agent` on Convex (set with `npx convex env set`) |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TOKEN`, `WHATSAPP_VERIFY_TOKEN` | Meta Cloud API |
| `PUBLIC_APP_URL` | used for the links the bot sends |

## Convex surface

`POST /agent` on `https://helpful-nightingale-562.convex.site` (header `x-agent-key`):

`context`, `touchChannel`, `inbound`, `outbound`, `session.save`, `shop.create`,
`catalog.upsert`, `catalog.setAvailability`, `shop.publish`, `shop.purge`.

`GET /catalog?slug=…` (or `?shopId=…`) is public and CORS-open; the shop page uses it
to show "Prices updated by the shop on WhatsApp".

## The dashboard side

`/seller` is the seller's own surface, separate from the buyer map: its own header
(Wordmark + SELLER badge + Map link), auth-gated, and scoped to shops the account owns.

- **Catalog panel** — every shop shows its `catalogItems` with the price, unit, source
  ("from a photo", "typed") and a sold-out toggle. Repricing here and repricing over
  WhatsApp hit the same table, so the two never disagree.
- **Claim code** — a WhatsApp shop is created with `ownerToken: wa:<waId>`, not an
  account. The bot sends a six-character `claimCode` when the shop goes live; entering it
  on `/seller` sets `ownerId` and mints the `ownerKey` the dashboard mutations check.
- **WhatsApp chip** — shops with a `sellerChannels` row show the number that registered
  them, so the seller knows which phone drives the catalog.

Server functions: `saveSellerItem`, `setSellerItemAvailability`, `removeSellerItem`,
`claimShopByCode` in `src/lib/seller/server.ts`; Convex side in `convex/seller.ts`.

## Behaviour notes

- Every inbound message is deduped on WhatsApp's message id in `waMessages`; both
  WhatsApp and Composio retry.
- Prices from photos and videos are never trusted blindly — they land in the draft
  catalog and the seller confirms with `PUBLISH`.
- Registration is a fixed script (`agents/src/registration.js`); the model is used for
  item extraction and command fallback, so a flaky model degrades rather than breaks.
- Shop links use the **slug** (`/shop/<slug>`), because `shops:list` returns
  `id: shop.slug`.
- Media is analysed inline (Gemini ≤18 MB). Larger files need the Convex storage hop,
  which is not built yet.

## Known gaps

- Meta media download is wired (`downloadMetaMedia`) but untested without a token.
- Composio send path is written against `POST /api/v3/tools/execute/{tool}` and needs a
  valid key to verify.
- The dashboard has no catalog editor yet; sellers change prices over WhatsApp.
- Templates for the 24-hour window are not set up.
