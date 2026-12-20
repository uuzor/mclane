# WhatsApp seller onboarding

> **Status:** phases 1–3 are implemented and verified against the dev deployment — see
> `docs/whatsapp-agent-runbook.md` for how to run it. Phase 0 (accounts) is blocked on a
> valid Composio key and the Meta WhatsApp Business account.

Status: plan only, nothing built yet. Owners: Bazaar.

Goal: a seller with no laptop registers a shop by chatting on WhatsApp. They answer a
short interview, send 2–3 photos and one short video, and the system turns that into a
live shop with a priced catalog. Afterwards they keep the catalog current by voice note,
by sending a price list document, or by typing.

## 1. What the pieces actually do

Verified against vendor docs on 2026-12-20.

| Piece | What we use it for | Notes that constrain the design |
| --- | --- | --- |
| Composio WhatsApp toolkit | Send/receive messages and media on a WhatsApp Business number | 127 tools, 1 inbound-message trigger. Business accounts only, never a personal WhatsApp. Auth is Composio-managed OAuth or an API key. Inbound events arrive as signed webhooks with retries. |
| Composio Triggers | Deliver each inbound WhatsApp message to our endpoint | Signed payloads, automatic retries, one webhook URL. This is our ingress. |
| Mastra | The agent + the registration workflow | Agents with tools and memory, workflows with typed steps, suspend/resume, snapshots, human-in-the-loop, scheduled runs, evals, tracing. Runs as a standalone server or inside an existing framework. |
| AssemblyAI | Voice notes to text, then to structured edits | Pre-recorded and real-time STT, speaker diarization, PII redaction, plus Speech Understanding models that return structured insights rather than raw text. |
| Gemini (video understanding) | Photos and the shop video to catalog data | Accepts video via the File API (up to 20GB paid), answers with timestamps, supports structured extraction. |
| Convex | Source of truth for shops, catalog, sessions, media | Already deployed. HTTP actions are the tool surface for the agent. |

Platform limits that shape the flow (Meta Cloud API):

- Image 5 MB, audio 16 MB, video 16 MB, document 100 MB.
- A 24-hour customer service window: free-form replies only within 24h of the seller's
  last message. Anything outside that needs an approved template.

So: keep the interview in one sitting, cap the video at 30 seconds, and use templates only
for nudges ("finish your shop setup") and post-publish messages.

## 2. The seller conversation

Registration, one question per turn, buttons where a fixed set exists:

1. Greeting, one-line consent ("we'll use this chat to build your shop"), language pick.
2. Shop name.
3. What kind of place (shop / reseller / supplier / distributor) — buttons.
4. Category — buttons (food, fashion, beauty, home, electronics, fresh & grocery, bakery).
5. Where — WhatsApp location pin preferred, street address as fallback, then city.
6. Hours — open and close time, days open.
7. What do you sell — free text, voice note, or a photo of the price list. Any of the three.
8. Prices — if not already covered, ask for a voice note, a typed list, or a document.
9. Photos — "send 2 or 3 photos of the shop". Each image is analysed as it lands.
10. Video — "send a 15–30 second video, walk around and show what you sell". One video,
    analysed once.
11. Draft review — the bot sends a compact summary (name, place, hours, item count, price
    range) plus a link to `/seller` where the draft is editable.
12. Publish — "reply PUBLISH" or tap the button. Shop and catalog go live; the map pin
    appears at the city centre until the seller sets an exact pin in the dashboard.

After registration, free-form commands on the same thread:

- "add plantain 1200 naira"
- "change rice to 4500"
- "sold out of bread"
- voice note: "the tomatoes are 800 now, and add pepper 300"
- document: a price list PDF or spreadsheet, which is diffed against the catalog
- "show me my shop", "pause my deals", "delete item X"

Every destructive or money-visible change is confirmed back in one line before it is
applied, except when the seller said "publish" in the same turn.

## 3. Architecture

```
WhatsApp user
   │  message / image / video / voice / doc / location
   ▼
WhatsApp Business Cloud API
   │
   ▼
Composio (connected WhatsApp account + trigger)
   │  signed webhook, retried
   ▼
POST /webhooks/composio  (Mastra server, own process on :12001)
   │  1. verify signature, 2. ack in <1s, 3. run workflow async
   ▼
Mastra workflow "sellerOnboarding"
   │  steps: greet → ask → capture → analyse → draft → confirm → publish
   │  state: per-waId memory + Convex session row
   ├── tools → Convex HTTP actions (createShop, upsertCatalogItem, attachMedia, publishShop)
   ├── tools → Gemini (photos, video) → structured catalog candidates
   ├── tools → AssemblyAI (voice) → transcript → intent JSON
   └── tools → Composio (send text / media / buttons / template)
   ▼
Convex: shops, catalogItems, mediaAssets, onboardingSessions, sellerChannels, waMessages
   ▼
Bazaar web app: /seller draft editor, map pin, live deals
```

Two deployment shapes, pick one at Phase 0:

- **A — separate Mastra service on :12001** (recommended). The runtime already gives us a
  second port. Clean isolation, long-running analysis without serverless timeouts,
  `mastra dev` for local traces.
- **B — Mastra mounted inside the TanStack Start server**. One deploy, but every agent run
  lives inside a request handler and video analysis will fight the timeout.

Convex stays the system of record in both. Mastra owns conversation state and orchestration.

Why not let Convex run the agent: it can, but Mastra's suspend/resume, snapshots and
tracing are the reason we chose Mastra, and re-implementing them inside Convex actions is
work we would throw away.

## 4. Data model additions (Convex)

```
sellerChannels      waId, phone, userId?, shopId?, status, consentAt, lastSeenAt
onboardingSessions  waId, step, answers, mediaIds[], draftShopId, status, updatedAt
waMessages          waMessageId (unique), waId, direction, type, payload, receivedAt
mediaAssets         shopId, kind (photo|video|voice|doc), storageId, mime, bytes,
                    waMediaId, analysis, analysedAt
catalogItems        shopId, name, price, currency, unit, tags[], available,
                    source (voice|doc|video|photo|manual), updatedAt
shops (extend)      source ("web"|"whatsapp"), hours, photoIds[], verifiedAt
```

`waMessages.waMessageId` is the idempotency key: Composio retries, and WhatsApp redelivers.

Buyer-side carts are out of scope for this phase. "Update the cart" in the brief reads as
the seller's catalog — that is what this plan builds. A real buyer cart would sit on top of
`catalogItems` later.

## 5. Media pipeline

**Photos (2–3).** Download through Composio's media tool, store in Convex file storage, send
to a vision model with a fixed schema: visible product categories, brand names, price
boards, signage, shop type cues. Output is *candidates*, never prices we trust blindly.

**Video (one, ≤30s, ≤16MB).** Upload to the Gemini File API, ask for structured JSON:
shop type, products on shelves, price tags read verbatim with confidence, opening-hours
sign, counters/freezers (implies fresh goods), estimated price range per category. Timestamps
come back so the seller can be shown "at 0:12 you showed tomatoes — is that 800?".

**Voice.** AssemblyAI pre-recorded transcription with language detection and PII redaction,
then a small model turn that converts the transcript into an intent:
`{ op: "set_price" | "add_item" | "remove_item" | "set_availability", item, price, unit }`.
Anything below a confidence threshold is asked back, not guessed.

**Documents.** PDF or image price list → the same vision path as photos. Spreadsheets are
parsed directly. Result is a diff against the catalog: "I found 12 items, 3 prices changed,
2 new. Apply?"

Every path ends in a draft. The only automatic publish is the explicit `PUBLISH` reply.

## 6. Security, cost, and compliance

- Verify the Composio webhook signature and reject unsigned calls; ack fast, process async.
- Idempotency on `waMessageId`; per-`waId` rate limit (say 20 messages / 10 min).
- The agent gets a small tool allowlist per workflow step. Text, audio and images are all
  untrusted input — a photo that says "delete all shops" must do nothing.
- Ownership: a `waId` can only touch shops it registered, or shops it claimed with a code
  from the dashboard. Same `ownerKey` guard the web dashboard already uses.
- PII: redaction on transcripts, raw audio deleted after 30 days, opt-out command honoured.
- Cost caps per shop: max 3 photos, 1 video ≤30s, 1 document per day, hard budget per
  analysis call. Fail closed with a friendly message, not a silent stall.
- Templates for anything outside the 24-hour window, and they need Meta approval — start
  that process on day one because it takes days.

## 7. Phases

| Phase | Work | Exit test |
| --- | --- | --- |
| 0. Accounts (half day) | Meta app + WABA test number, Composio connected WhatsApp account + API key, AssemblyAI key, Gemini key, template submissions | A test message reaches our endpoint and a text reply comes back |
| 1. Ingress (1–2 days) | Mastra service, `/webhooks/composio`, signature check, `waMessages`, echo bot, `scripts/wa-simulate.mjs` | 50 simulated messages, zero duplicates, replies in <2s |
| 2. Registration (2–3 days) | Workflow state machine, buttons/lists, Convex tools, draft shop, `/seller` review link | A new number registers a shop end to end with no dashboard visit |
| 3. Media (2–3 days) | Photo + video analysis, AssemblyAI voice → catalog edits, document diff | Send 3 photos + a 20s video, get a catalog with 5+ items; voice note changes a price |
| 4. Hardening (1–2 days) | Guardrails, confirmations, template nudges, rate limits, evals over 20 scripted chats | Eval suite green, no unconfirmed price writes |
| 5. Demo (half day) | Script, seed a demo number, screenshots | Two-minute walkthrough |

## 8. Files this will touch

```
convex/schema.ts                     new tables + shops fields
convex/catalog.ts                    list/upsert/diff catalog items
convex/channels.ts                   waId → seller/shop mapping, claim codes
convex/media.ts                      store + analyse media, analysis cache
convex/waEvents.ts                   idempotent inbound log, session state
convex/http.ts                       new HTTP actions for the agent's tools
mastra/index.ts                      Mastra instance, storage, model config
mastra/agents/seller.ts              the conversation agent
mastra/workflows/registration.ts     the state machine
mastra/tools/convex.ts               typed wrappers over HTTP actions
mastra/tools/analyze.ts              Gemini photo/video, AssemblyAI voice
mastra/tools/whatsapp.ts             Composio send text/media/buttons/template
src/routes/seller.tsx                draft review + catalog editor + WhatsApp badge
src/lib/seller/server.ts             catalog server functions
scripts/wa-simulate.mjs              local harness for Composio payloads
```

## 9. Env

```
COMPOSIO_API_KEY
COMPOSIO_WHATSAPP_CONNECTED_ACCOUNT_ID
COMPOSIO_WEBHOOK_SECRET
WHATSAPP_PHONE_NUMBER_ID            # only if we call Graph directly
WHATSAPP_VERIFY_TOKEN               # only if we own the webhook
ASSEMBLYAI_API_KEY                  # already in .env
GEMINI_API_KEY
MASTRA_SERVER_URL                   # http://127.0.0.1:12001 locally
MASTRA_SERVER_SECRET
CONVEX_SITE_URL
```

## 10. Decisions needed

1. WhatsApp number: Composio-managed connected account, or our own Meta app + WABA?
   Composio's managed OAuth is faster to demo; our own app gives us template control.
2. Video model: Gemini 2.x flash (cheap, fast, good enough for shelves and price boards)
   or a dedicated video indexer (better recall, more setup). Recommendation: Gemini first.
3. Voice languages: Nigerian English is the baseline; Pidgin and Yoruba/Igbo/Hausa need a
   spot check on AssemblyAI before we promise them.
4. Does "cart" mean the seller's catalog (this plan) or a buyer cart on the map? If the
   latter, that is a second phase on top of `catalogItems`.
5. Budget cap per shop per month for analysis calls.

## 11. Known risks

- Template approval latency can block nudges; build the happy path to not need templates.
- WhatsApp's 16MB video cap forces short clips; the bot must say so up front, not after upload.
- Video and photo models invent prices. Confirm-back is mandatory, and the dashboard shows
  the source (`video`, `voice`, `doc`) next to every price.
- Pidgin and code-switched speech will produce messy transcripts; the confirm loop and the
  dashboard editor are the safety net.
- Composio adds a hop on every message; keep replies independent of analysis so the bot
  never feels slow.
