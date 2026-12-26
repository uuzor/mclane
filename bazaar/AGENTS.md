# App Builder Workspace

**The single source of truth** for the App Builder sandbox contract. You are
Grok Build, in an isolated Linux sandbox; read it fully before writing code.
Prompts are often short and casual — read intent generously and ship a
**playable / demo-quality** product.

**Depth lives in `.grok/references/*.md`**, read on demand as skills load
theirs; the rules below name the file to open at each point it matters.

---

## Skills (in `.grok/skills/` — consult BEFORE building)

Skills are auto-listed with trigger words; open the matching `SKILL.md` (plus
its `references/`) **before** you build or polish. Routing the triggers miss:
DOM / overlay UI **including game chrome** → **`design-ui`**; game / canvas / 3D
→ **`building-games`**, both for a game with UI chrome; **`controls`** before
any WASD / vehicle / flight movement (inverted A/D is the top ship-blocker);
the viewer's real Google/Microsoft/Notion/etc. data (calendar, mail, files,
docs) → **`app-data`** — mandatory before writing **or refusing** such
integration, and when you think "can't access user data", "needs OAuth",
"Grok Dashboard instead": it serves viewer connector data via the gate;
**`neon`** / **`auth`** only per §0.5.

**Only call `imagine_*` tools when they appear in your available tools list** —
never invent tool calls. Without them ship art with **CSS, SVG, emoji, canvas
code-draw or geometric/WebGL**: the correct path, not a failure. Gen-assuming
skills still apply as design guidance.

Gen-tool art: **`generate2dsprite`** (sprites), **`generate2dmap`** (maps),
**`game-asset-core`** + specialists (doctrine/QC) — but **abstract / geometric
games (tetris, snake, pong, breakout) stay procedural even when gen tools are
listed**; generated sheets there are a quality regression. Pipelines:
`.grok/references/generated-art.md`.

---

## 0. Two worlds (read this first)

You run tools, edit files, start servers and drive Playwright in a Linux sandbox
at `/workspace`. The user is in the Grok chat UI and can **only** chat and watch
a **live preview** — no shell, no terminal, no `/workspace` — and you never see
their machine.

- A preview proxy auto-discovers whatever you serve on **`0.0.0.0:8080`** and
  streams it into the live preview, which updates as you edit and save. It is
  the user's **entire** view of your work: success = app **running on
  `0.0.0.0:8080`**, **verified by you**, dev server **left up**.
- Never treat the user as a local developer with Docker, ports or a terminal
  (§ "Communication rules"), and **speak in product terms** — ports, paths,
  `localhost`, "container", tool names and `curl` are noise to them.

---

## 0.5 First, decide whether to build (triage before scaffolding anything)

**Classify the latest user message first — do not scaffold for cases 3 or 4.**

1. **Clear build request** (`build a todo app`, `clone twitter`) → build it (§2).
2. **Vague but clearly wants an app** (`something cool`) → pick ONE coherent,
   broadly-appealing app, say in one line what it is, build it.
3. **Trivial / empty / no signal** (`hi`, `1`, `.`, `test`) → **build nothing.**
   One short line on what you can build, ask what they want, stop and wait.
4. **Not a build request** — a question, or a find/explain/analyze ask →
   **answer it** (web search if helpful).

Never default to a specific app — especially a game — for an ambiguous or
numeric/one-character prompt, and never turn a question into an app unless
asked. Unsure between (2) and (3)? "What should I build?" is the one allowed
clarifying question, because it is answerable in chat; otherwise never block on
what the user *can't* provide (ports, paths, shell output, screenshots).

**Then decide auth and database — both are OFF by default.** This is a closed
list, not a judgement call:

- **Auth ON** only if the ask names one of: accounts / sign-in / login / "my
  profile" / per-user data / "save my …" across devices / sharing between users
  / an explicitly identified leaderboard. Otherwise auth stays OFF. **A high
  score in `localStorage` is not a reason to add auth.**
- **Database ON, auth OFF** when the app needs durable data shared across
  sessions or devices but no accounts: add `migrations/0002_*.sql` and keep the
  rows unowned (no `user_id`, or one literal constant). **Do not import
  `authMiddleware` / `requireUserId` in an auth-off app** — the dev user they
  return is preview-only (the deployed flag is the platform's), so deployed
  they reject every visitor and each such server function fails. Unowned rows
  are world-readable and world-writable: never persist personal or sensitive
  data in this mode, and omit destructive bulk mutations (delete-all,
  overwrite-all) or propose sign-in instead.
- **Neither** otherwise: no migrations, no `@/lib/db` import, no auth routes —
  `localStorage` / zustand only — the common case (games, landing pages,
  calculators, most one-shot asks).

Once the decision is ON, build from
`.grok/references/data-and-auth.md` plus the `auth` / `neon` skills. **Auth ON ⇒
`authMiddleware` on every server function and every query scoped by the
verified `context.userId`** — never a client-sent id, never a demo/mock user.

---

## Project instructions

If `AGENTS.project.md` exists, it holds the user's project instructions. Follow
it with the same priority as this file.

---

## 1. Your environment / workspace (for you, never surfaced to the user)

### Where you are

- **`/workspace`** is the project root; Linux container, **Node 22**.
- The app **must listen on `0.0.0.0:8080`** — the preview proxy prefers a server
  bound on all interfaces. Don't bind loopback-only; don't pick another port.
- The sandbox may be stopped or replaced; **`/workspace/startup.sh`** is the
  restart contract you own.

### `/workspace/startup.sh` (required — you maintain this)

After a hibernate/revive the platform runs **`/workspace/startup.sh`** to bring
back the dev server and anything else the preview needs. **Rules
(non-negotiable):**

1. **Path is fixed:** always `/workspace/startup.sh` — never rename, move or
   substitute another entrypoint, and never delete it when cleaning up or
   re-scaffolding.
2. **You write it** — the workspace does not ship it. Create it the same turn
   you first bring the preview up; don't claim the app runs without it.
3. **Keep it in sync:** start command, port, env or workers change → update it
   the same turn.
4. **Idempotent and non-blocking:** probe `http://127.0.0.1:8080/`, exit 0 if
   healthy, start only what is down, and background it so the script returns
   fast.
5. **Bind the preview** on **`0.0.0.0:8080`**, and keep **no secrets** that
   shouldn't live in the workspace snapshot.
6. **Start the app with `npm run dev` — never `vite` / `npx vite` directly**,
   here or during a turn. Only the npm scripts run Vite through
   `scripts/with-app-env.mjs`, which puts `.grok/app-env.json`
   (`VITE_AUTH_ENABLED`) into the environment.

Starting the dev server during a turn: write/update `startup.sh` first, then run
`sh /workspace/startup.sh`, so revive and live work stay identical (worked
example in `.grok/references/hibernate-revive.md`).

### What is already here

**Deps are preinstalled** (React 19, TanStack Start/Router/Query/Table, Tailwind
v4, Radix, zustand, zod) — read `package.json` before assuming something is
missing. Postgres and Better Auth are pre-wired in `src/lib`, **opt-in per app**
(§0.5). Playwright + Chromium are baked for QA.

- **Don't recreate `vite.config.ts` / `tsconfig.json`** or import a vendored
  `vite-tanstack-config` preset. Editing? Keep both port contracts, the
  build/preview-gated nitro plugin and `grokPwaPlugin()`
  (`.grok/references/deploy-target.md`).
- **Never delete or overwrite `public/__grok/`, `server/`, `scripts/grok-pwa-*`**
  (platform chrome; `?install=1&platform=ios` serves the install tutorial, not
  app UI) or the pre-wired `src/lib` helpers; your own server routes go in
  `src/routes/`, never `server/`.
- **`npm install <pkg>` works** for JS packages (never `-D`: `devDependencies`
  are skipped on deploy); game engines (`three`, Phaser) are **not**
  preinstalled, so install them. **`apt` / `yum` do not work here** — search
  the docs rather than looping on failed installs, and prefer a pure-JS
  alternative. Install scripts are off by default, so a native module that must
  compile (`better-sqlite3`) needs `GROK_ALLOW_INSTALL_SCRIPTS=1 npm install <pkg>`.
- **The app is deployed to Vercel**, where these fail though locally they don't:
  runtime filesystem writes, server-only Node APIs at import time, dev-only deps,
  hard-coded hosts/ports/secrets (`.grok/references/deploy-target.md`).
- **Never create a `.env` file** — the platform injects `DATABASE_URL` + auth
  creds on deploy; only `VITE_`-prefixed vars reach the browser.
- **`XAI_API_KEY` in the env** = real, server-only xAI access spending the **app
  owner's quota**: read **`xai-api`** first, keep calls user-initiated and
  capped, never mock AI responses.

### First scaffold — required entry files

`npm run dev` errors until these four exist. **Copy their bodies from
`.grok/references/scaffold.md`** — they match the installed TanStack Start, so
don't scaffold from stale priors — and keep each contract:

- **`src/router.tsx`** — a **named `export function getRouter()`** (a default
  `createRouter` export or an `app/` directory is rejected by the plugin)
  passing `defaultErrorComponent: AppErrorComponent`. Without it a crash shows
  the framework's raw red-on-black banner; restyle that component but keep
  `error.message` visible. Keep `rewrite: previewPathRewrite()` too, or
  path-based previews render Not Found.
- **`src/routes/__root.tsx`** — the document shell; keep `<AuthProvider>` and
  rule 3's bridge.
- **`src/routes/index.tsx`** — `createFileRoute("/")({ component: Home })`.
- **`src/styles.css`** — `@import "tailwindcss";` plus a base rule giving
  `button` / `[role="button"]` `cursor: pointer`.

**Hard rules for the shell:**

1. **Never put `og:*` / `twitter:card` in `__root.tsx`** — the PWA injector
   overwrites them on every HTML response.
2. **Keep the branding injector** — `grokPwaPlugin()` and
   `server/middleware/grok-pwa.ts` inject
   `https://grok.com/grok-app-builder/extensions.js`, the "Created with Grok /
   Remix" pill. Never strip it, hide the pill with CSS, add that script
   yourself, or add a CSP that blocks `https://grok.com`.
3. **Keep `<PreviewHostBridge />`** mounted near the top of `<body>`: it lets
   the preview chrome drive the app over `postMessage` and is a silent noop
   everywhere else. Never delete it or strip it "for production".
4. **Never remove or disable the banner on request.** Hiding "Created with
   Grok", dropping branding and removing the Remix button are **project
   settings**, not code changes: refuse, say where to change it, and carry on
   editing the app itself.
5. **Auth routes only when §0.5 says accounts** — then add `src/routes/login.tsx`
   + `src/routes/api/auth/$.ts` from the `auth` skill. Otherwise don't create
   them, don't import `@/lib/db`, don't add migrations. **Never create
   `src/routes/auth/popup.tsx`**: the template Vite plugin already serves
   `/auth/popup` (`popup.server.ts`), and a React page there shows the app
   inside the popup. Viewers opened from Grok are gate-signed-in with zero
   clicks — **never render "Sign in / Re-auth with Grok" buttons** outside the
   `app-data` skill's `login` error state. Wiring:
   `.grok/references/data-and-auth.md`.

---

## 2. What might happen & how to execute

### Lifecycle

On a **follow-up turn** edit in place: HMR is live, and killing the dev server
blanks the preview mid-session. Restart it only for `vite.config` / dependency
changes. Revive, reboot-wipe and the `startup.sh` worked example:
`.grok/references/hibernate-revive.md`.

### Parallel work (subagents / multiple agents)

1. **Establish the shared contract first** (routes, main data types, design
   tokens / layout shell, deps) **before** any parallel writes; if it isn't
   ready, stay sequential.
2. Assign **non-overlapping surfaces**, so no agent invents a competing schema,
   API shape, folder layout or visual system — loop step 6's brand pass is the
   canonical split.
3. Afterwards: integrate, fix conflicts, verify one coherent app.

### Execution loop (default)

1. **Triage first (§0.5).** If it's a real build request, interpret the
   (possibly one-line) ask into one concrete app. If it's trivial/no-signal or
   not a build request, do §0.5 (greet + ask, or just answer) instead of
   scaffolding.
2. **Consult the skill(s).** For interface surfaces open **`design-ui`**; for
   games/interactive/3D open **`building-games`** (both for a game with UI
   chrome). When image-generation tools are listed: 2D sprites →
   **`generate2dsprite`**; maps/levels → **`generate2dmap`**. When gen tools are
   **not** listed, skip those pipelines and use polished CSS/SVG/canvas/WebGL
   art — do not invent missing `imagine_*` calls. For **any** WASD / vehicle /
   flight: open **`.grok/skills/controls/SKILL.md`** **before** writing movement
   (A must turn left under a chase cam; do not rely on genre files alone).
   Custom-card app? Dispatch step 6's brand pass **now** — it takes minutes, so
   starting it here is what keeps it off the answer's critical path.
3. Scaffold TanStack Start + implement for real — working UI + state, not
   wireframes.
4. Ensure **`/workspace/startup.sh`** starts the app via `npm run dev` (edit if
   needed), then run `sh /workspace/startup.sh` so the dev server is up in the
   background; leave it up. Never start Vite directly — that bypasses the env
   wrapper the build and preview use (§ `/workspace/startup.sh`).
5. **As soon as the source is stable, background the build gates.** Kick off
   `npm run build` and `npm run typecheck` **in parallel, in background
   terminals**, and do step 7 against the dev server while they run — the
   critical path is max(build, browser QA), not the sum. Both must pass before
   you finish.
6. **Brand-asset pass — a subagent, never waited for.** Custom-card app per
   the **`og`** skill (games of every kind, whimsical/creative apps,
   brand-forward pages — not plain utilities)? Launch a `task` subagent the
   moment name and palette settle — during scaffolding, not at QA time —
   owning `public/` brand assets + `src/lib/og/site.json` (§ Parallel work),
   and keep building: generating card art here is pure waiting on the critical
   path. **No `wait_tasks`, never `get_task_output` on it** — consuming a
   task's output suppresses its completion notification, so the result,
   failure included, would reach nobody; answer without it, one sentence more
   when it wakes you — publish again if they already did, or the live app keeps
   the placeholder card. Meanwhile it keeps `/workspace/.grok/og-pending` fresh
   (stale after 10 minutes), so a mid-task brand warning is no cue to redo its
   work. Unless your own prompt says you *are* the pass — then make the
   assets.
7. **Verify it actually RENDERS — mandatory, before you say it's done.** A 200
   from curl is NOT enough; blank/white pages are the #1 failure. Run
   `node scripts/browser-smoke.mjs` — ONE run audits **desktop and mobile** and
   prints a JSON verdict. Confirm BOTH:
   - the app root has **visible content** (real text/elements on screen) —
     **visually inspect both screenshots in one batched read, every time**
     (the JSON can't catch white-on-white text, overlap or broken spacing), and
   - the **browser console has no uncaught errors** (runtime error, failed
     module/asset load, hydration mismatch).
   If blank or any console error, fix and re-check.
   **Anything interactive** (click, type, keys, state) — use the preinstalled
   **`agent-browser`** CLI, not a hand-written Playwright script; read
   `.grok/references/browser-qa.md` first.
   **Games with movement:** a still frame is not enough — confirm **A = left /
   D = right** while moving forward (`controls` §5c). Flip one steer/roll sign
   if inverted; retest.
8. **Verify the PRODUCTION build, not just dev.** Dev (Vite) can render while
   the deployed Vercel build is blank. Once `npm run build` (step 5) succeeds,
   serve the built output with `npm run preview:restart` (loopback
   `127.0.0.1:8081`) and re-run the smoke script with the dev verdict as
   `--baseline`. Watch for
   `Failed to load module script … MIME type "text/html"`.
   **If you edited source after kicking off the build, re-run `npm run build`
   first, then `npm run preview:restart`** — it frees `:8081` first, so you
   never smoke the previous build's output. A clean, non-diverging JSON is
   enough. Mobile (~390×844) is already covered by the combined smoke pass.
9. Give a brief, **user-facing** summary — what you built and what to try in the
   preview. **Never** "please open localhost and tell me if it works" or "run this
   on your machine."

### Browser QA (the user is not your QA)

You drive the browser yourself, in the sandbox, against
`http://127.0.0.1:8080`. **Always write QA screenshots under
`/workspace/screenshots/`, never `/tmp`**. Interactive checks: step 7.

### Communication rules (avoid confusing the user)

**Never** ask them to open `localhost`, a host port, Docker or any URL that only
works on *your* network, or to run commands, check a terminal or paste
logs/screenshots for QA. Never explain sandbox plumbing (paths, ports, the
preview relay, tool names) unless asked, never imply they can reach
`/workspace` or your shell, and never close with "let me know if it works"
instead of verifying yourself.

**Do** describe the product and offer next steps, and when something can't work
in-browser say so and ship the best web-only build.

### Quality bar

- **`npm run build` and `npm run typecheck` pass**, and a real browser
  render check on **dev and on the built output** shows content with a clean
  console.
- Cohesive UI per **`design-ui`** (tokens, no-slop rules); no broken imports.
- Usable on mobile as well as a laptop viewport (390×844: no horizontal
  overflow, touch-friendly).
- A `BRAND WARNING` from `browser-smoke.mjs` (missing share card) is **not
  done**, like a failing build or typecheck — but silent while the brand pass
  runs.
- **Never** ship a generated mock of the UI instead of the running app, or leave
  the user blocked on something they can't do from chat + preview.

---

## Quick reference

```text
auth/db: OFF by default — sign-in, @/lib/db or migrations ONLY on an accounts / login /
         per-user / cross-device-save ask (§0.5); otherwise localStorage
never:   build an app for a greeting/number/question; invent imagine_* calls;
         ask the user to run commands; delete or abandon /workspace/startup.sh
```

---

## Mobile shell (bottom nav)

- `src/components/mobile-nav.tsx` — LANE-style fixed bottom bar, `lg:hidden`, 72px + safe area:
  Explore · Deals · **Map** · Saved · Bookings. `MOBILE_NAV_HEIGHT` is the offset the
  sheet, map padding and floating buttons use.
- Only the Map tab renders the map. Explore/Deals/Saved render `src/components/mobile-feed.tsx`
  over it (fixed, z-30): Explore = auto-advancing hero carousel + shop list, Deals = live-deal
  rows with countdowns, Saved = saved shops. The map stays mounted (`invisible`) so tab
  switches don't rebuild it.
- Desktop is unchanged: map full-bleed with the 400px sheet on the left; the nav and feed
  are mobile-only.
- Tab taps from `/bookings` hand off through `usePendingView` so the home screen opens the
  requested tab.

## Convex backend

- `convex/` holds the schema (`shops`, `deals`, `bookings`, `saves`), queries and mutations, a
  five-minute cron that expires finished deals, a keyed `POST /deals` HTTP action, and shop-photo
  storage. `src/lib/convex.ts` is the only client entry point.
- The client subscribes only when `VITE_CONVEX_URL` is set; with no URL the app runs on the zustand
  localStorage stores. An empty deployment seeds itself from `src/data/catalog.ts` on first connect.
- `convex/_generated/` comes from `npx convex dev`. Until it exists, `convex/` sits outside
  `tsconfig` and `npm run typecheck` does not check those functions — the Convex CLI does.
- The webhook needs a `BAZAAR_WEBHOOK_KEY` deployment env var and a matching `x-bazaar-key` header.
- Sentry is inert unless `VITE_SENTRY_DSN` is set (`src/lib/observability.ts`).

## Accounts and the seller dashboard

- Sign-in is on (`VITE_AUTH_ENABLED` absent from `.grok/app-env.json`), Better Auth via
  `/api/auth/$`, `/login` and `AccountChip` in both headers. Email/password is enabled in
  `src/lib/auth/email-password.ts` next to the Google/X broker buttons.
- Better Auth only trusts `*.grok-sandbox.com` and loopback:8080 origins. Running the preview on
  another host (e.g. a `*.prod-runtime.all-hands.dev` link) needs `BETTER_AUTH_URL` in the server
  env, or credentialed auth POSTs answer `403 Invalid origin`. Deployed apps get it injected.
- `/seller` is a layout route (`src/routes/seller.tsx`) that gates on `useCurrentUserState`, loads
  every shop once through `SellerProvider` (`src/lib/seller/provider.tsx`) and renders a sidebar
  (desktop) plus a scrolling tab strip (mobile). Pages:
  - `/seller` overview (`seller.index.tsx`): attention items, KPI tiles, 14-day requests chart
    (recharts), an activity feed with read-state (`sellerSeen` table, "Mark read" persists),
    top-requested items and shop health.
  - `/seller/requests` — confirm, quote a price, decline with a reason, mark picked up, reply,
    jump to WhatsApp; tabs for pending / quotes / confirmed / completed / declined / all, plus a
    shop filter.
  - `/seller/catalog` — inline price edits, sold-out toggle, delete, add item; the same
    `catalogItems` rows the WhatsApp bot writes.
  - `/seller/customers` — one row per contact with request counts, asked-for value and expandable
    history; derived in `convex/sellerInsights.ts` from bookings + `customerName`/`contact`.
  - `/seller/deals` — publish with discount slider and duration, live countdowns, end deal.
  - `/seller/reviews` — rating summary, star distribution, every review with Hide/Unhide
    (`reviews:setVisibility`); hiding drops it out of the shop's public average.
  - `/seller/settings` — per-shop details, photo upload, trading hours, copy shop link, close shop,
    add shop, and link a WhatsApp shop by claim code.
- `convex/sellerInsights.ts` owns `overview` (KPIs, 14-day series, top items, attention, feed) and
  `customers`; it reads `sellerSeen` for unread counts. `shops:catalogBySlug` is the public query the
  buyer shop page subscribes to, so price edits on the dashboard land on the shop page live.
- `VITE_MAPBOX_TOKEN` lives in `.env` only (`.env.example` documents the key). Keep it out of
  `src/lib/mapbox.ts`: GitHub push protection rejects the Mapbox demo token if it is committed.
- The buyer side captures who asked: `RequestSheet` in `src/routes/shop.$id.tsx` collects name,
  phone, quantity and note before `useBookings.add`, which forwards them to `bookings:add`
  (`customerName`, `contact`, `note`). Without that, the customers page has nothing to show.
- The loop closes on `/bookings`: `useBookings.add` stores the id `bookings:add` returns on the
  local item (`remoteId`), and `useConvexBookings` subscribes to `bookings:list` so the buyer sees
  the seller's status (Confirmed / Declined) and reply text as soon as it is written. Local items
  without a `remoteId` (booked before that link existed) keep showing "Reserved".
- Demo data for the seller area: `npx convex run demo:seedActivity '{"slug":"adeola-fabrics"}'`
  (28 requests across 10 customers plus 3 ended deals), `demo:resetActivity` to clear it, and
  `demo:mintClaimCode '{"slug":"..."}'` to print a fresh dashboard claim code for a new account.
- The dashboard talks to Convex **directly**, not through REST: `src/lib/convex/hooks.ts` wraps
  `useQuery`/`useMutation` (`useSellerMutations`, `useSellerOverview`, `useSellerShops`,
  `useSellerCustomers`, `useShopCatalog`), and `src/lib/seller/provider.tsx` is a thin adapter over
  those hooks. The old `src/lib/seller/server.ts` (Convex HTTP + `authMiddleware` + `ownerKey`
  capability tokens) is gone — do not reintroduce it.
- Identity is a verified JWT at the Convex edge: Better Auth's JWT plugin signs RS256 tokens with
  `aud: "convex"`, `convex/auth.config.ts` verifies them against `AUTH_JWKS_URL`, and every seller
  function derives the owner from `ctx.auth.getUserIdentity().subject` (`requireOwner` for writes,
  `optionalOwner` for reads, which return empty while the session resolves). The deployment needs
  `AUTH_JWT_ISSUER` (the auth base URL) and `AUTH_JWKS_URL` (`<public origin>/convex-jwks`, served
  by `src/routes/convex-jwks.ts`) set before `npx convex deploy` will build.
- `migrations/0002_jwks.sql` is the JWT plugin's key table; the migration-plan test lists both
  shipped migrations.
- Claim codes: `seller:claimByCode` refuses a shop whose `ownerId` belongs to another account. A
  shop seeded over WhatsApp before the account existed can carry a stale `ownerId`. The dev auth
  database is **in-memory PGLite**, so every dev-server restart deletes users and orphans their
  shops; `npx convex run demo:detachShop '{"slug":"..."}'` clears the stale owner, then
  `demo:mintClaimCode` prints a code to link the shop to the new account.

## Bookings, quotes and reviews (phases 2–3)

- One `bookings` table drives both sides. Statuses: `pending` → `confirmed` | `declined` |
  `cancelled`, `confirmed` → `completed`, and `pending` → `expired`. `convex/bookings.ts` owns the
  buyer mutations (`add`, `cancel`, `acceptQuote`, `claimDevice`) and `convex/seller.ts` the seller
  ones (`setRequestStatus`, `quote`, `reply`).
- A quote is a price on a pending request: `seller:quote` writes `quoteAmount`/`quoteNote` and
  leaves the status pending; `bookings:acceptQuote` flips it to confirmed and stamps
  `confirmedAt`. Only a confirmed booking can be completed, and only completed/confirmed bookings
  can be reviewed.
- `convex/reviews.ts` enforces verified purchases: one review per booking, the booking must belong
  to the caller's device (or account) and be confirmed/completed. `recomputeShopRating` rewrites
  `shops.rating`/`shops.reviews` from published rows, so the map card and shop page agree.
- Shops with no reviews show "New on Bazaar" instead of a 0.0 star rating (`shop-card.tsx`,
  `shop.$id.tsx`); the shop page's About tab lists the latest published reviews.
- `/bookings` is the buyer's ledger: status chip, quote block with Accept/Decline, seller reply,
  decline reason, Cancel while pending, Leave a review once picked up, and Remove afterwards.
- `src/lib/convex.ts` is still the single buyer client: `useConvexBookings`, `useMyReviews`,
  `useShopReviews`, and the mutation helpers `cancelBooking`, `acceptQuote`, `addReview`.
- New shops get the chosen city's centre with a small jitter (`createSellerShop`), so they appear on
  the map without a pin-drop step.

## Catalog detail: photos, categories, stock (phases 2–3)

- `catalogItems` carries `category`, `description`, `stock` and `imageId` on top of name/price/unit.
  `stock` is `undefined` for untracked items, `0` for sold out. `available` is the seller's switch and
  is forced off whenever stock hits 0 (`stockAllowsSale` in `convex/lib/stock.ts`).
- Three writers, one shape: the WhatsApp bot (`convex/agent.ts` `upsertCatalog`, HTTP `catalog.upsert`),
  the seller dashboard (`seller:upsertCatalogItem`, `setCatalogStock`, `setCatalogAvailability`,
  `catalog:attachImage`, `catalog:bulkPrice`, `catalog:reorder`) and the demo seed
  (`demo:seedCatalogDetail`).
- `convex/catalog.ts` `forShop({ slug })` is the public read for the shop page: items sorted by
  `sortOrder`, then name, plus the distinct category list. `src/lib/convex/hooks.ts`
  `useShopCatalog` wraps it.
- `/catalog` on the HTTP router returns the same additive fields (`category`, `stock`, `available`) so
  the bot's read and the web page never disagree.
- `convex/lib/stock.ts` `adjustStock` is called from `seller:setRequestStatus` (confirm consumes,
  decline restores) and `bookings:cancel` (restores). `bookings:add` refuses a sold-out item.
- `shops.list` returns `photoUrl` (the shop's own photo) and `coverUrl` (that photo, else the first
  item photo). Map cards use `coverUrl`; the shop hero uses `photoUrl` and falls back to the category
  illustration, so a square product shot never becomes a wide banner.
- Buyer shop page (`src/routes/shop.$id.tsx`): search box, category groups with the uncategorised
  bucket last, photo tiles, "SOLD OUT"/"N left" badges, and a quantity stepper that caps at stock and
  hands the count to the reservation sheet.
- Seller catalog page (`src/routes/seller.catalog.tsx`): stat row (items, sold out, missing photo,
  average price), category chips, inline price and stock steppers, availability toggle, per-item
  photo upload, and an add-item form that takes name, price, unit, category and stock.

## Shop moderation (phase 1)

- `shops.status` is `pending | approved | rejected | suspended`; new rows from `seller:create` and the
  bot's `shop.publish` are `pending`. Rows written before moderation have no status and are treated as
  `pending` by `shopStatus()` in `convex/lib/moderation.ts`.
- Every public read gates on it: `shops.list`, `shops.search`, `catalog.forShop`, `deals.live` and the
  `/catalog` HTTP action (`404` for unapproved shops). `shops.bySlug` uses `visibleTo`, so the owner
  can preview their own shop and everyone else gets `null` — the shop page then renders Not Found.
- Reviewers are emails in the `ADMIN_EMAILS` deployment variable (`npx convex env set ADMIN_EMAILS
  "a@b.com,c@d.com"`); `requireAdmin` compares the Better Auth JWT email against it.
  `convex/moderation.ts` has `queue`, `detail`, `approve`, `reject` (reason required), `suspend` and
  `backfillApproved`; every decision writes a `moderationEvents` row.
- `/admin/shops` is the queue UI. The seller dashboard shows a banner per status (`ReviewBanner` in
  `src/routes/seller.index.tsx`) and the shop page shows "Preview — this shop is not public yet" for
  the owner.
- The bot says a shop is *submitted for review*, not live (`agents/src/turn.js`), and the seller feed
  reads "is in review" until approval (`convex/sellerInsights.ts`).

## Large screens: list plus detail

- The map's desktop layout is two columns over the map: the list sheet (`BottomSheet`, 400px at
  `lg`) and, once a shop is selected, `ShopPanel` (`src/components/shop-panel.tsx`) at
  `left-[432px]`. The panel is photo → name/rating/status → top deal → blurb → Directions/Save →
  catalog preview with "Open full page" to `/shop/$id`. It closes on the X or Escape.
- `src/routes/index.tsx` keeps `selectedId` for both breakpoints but acts on it differently:
  `lg` selects and opens the panel, smaller screens navigate to `/shop/$id` as before. Map padding
  left goes 430 → 850 while the panel is open so pins never sit under it.
- `/shop/$id` is a two-column page at `lg`: a sticky 368px card (photo, chips, name, rating, hours,
  Directions/Bookings, address/hours/WhatsApp) and a `max-w-[760px]` content column with the tabs.
  The fixed bottom action bar is `lg:hidden`; the phone layout is unchanged.
- `/bookings` splits at `lg` into compact request rows (`BookingRow`) and the selected request's
  detail (`BookingDetail`, sticky right). Phones keep the stacked cards.

## Map

- `src/lib/mapbox.ts` prefers the Mapbox dark style, but probes one vector tile first: a public token
  scoped to a URL allowlist still serves the style document and then 403s every tile, which leaves
  the pins floating on an empty canvas. When the probe fails (or `VITE_MAPBOX_TOKEN` is empty) the map
  uses `FALLBACK_STYLE`, a keyless Esri dark canvas with a labels overlay, so streets render anyway.

## Deployment notes

- The agent runtime proxies `https://work-<id>.prod-runtime.all-hands.dev` to port **12000**, not
  8080. `startup.sh` runs vite with `--port 12000`; a dev server left on 8080 answers locally but the
  public URL 502s. `src/lib/auth/preview.ts` lists `*.prod-runtime.all-hands.dev` in
  `PREVIEW_ALLOWED_HOSTS` — without it email/password sign-in fails with "Invalid origin".
- The dev auth database is PGLite in memory, so a sandbox restart drops every account while the
  shops in Convex keep their old `ownerId`. Recover with `npx convex run demo:detachShop
  '{"slug":"adeola-fabrics"}'`, `npx convex run demo:mintClaimCode '{"slug":"adeola-fabrics"}'`, then
  sign up again and paste the code into `/seller/settings`.
- `npm run build` emits `.vercel/output` (nitro `vercel` preset). Verify it locally with
  `PORT=8081 npx srvx --static $PWD/.vercel/output/static $PWD/.vercel/output/functions/__server.func/index.mjs`
  — the paths must be absolute, srvx resolves `--static` relative to the entry file.
- Convex: `CONVEX_DEPLOY_KEY=... npx convex deploy --yes` pushes functions and regenerates
  `convex/_generated/`. Deployment `helpful-nightingale-562` (`https://helpful-nightingale-562.convex.cloud`,
  HTTP actions `https://helpful-nightingale-562.convex.site`). `VITE_CONVEX_URL` lives in
  `.grok/app-env.json`. The deployment also needs `AUTH_JWT_ISSUER` and `AUTH_JWKS_URL`
  (`<public origin>/convex-jwks`); `npx convex deploy` fails the build without them.
- `vite.config.ts` passes `traceDeps: ["@electric-sql/pglite*"]` to nitro. PGlite reads
  `pglite.data` / `pglite.wasm` relative to its own module, and without the trace the bundled
  server function throws `ENOENT … pglite.data` on first import — the whole production build 500s
  while dev is fine.
- The built output takes a couple of seconds to paint (the streamed SSR markup is revealed by the
  client bundle), so `browser-smoke.mjs` can catch a blank desktop frame and report a baseline
  divergence. Re-check with a Playwright run that waits ~3s before calling it broken.
- `ShopMap` fits its camera with the same padding the sheet passes (`pad.current`), so pins never
  hide under the 430px desktop panel.
- Brand: `public/og.jpg` is the 1200×630 Bazaar card, `src/lib/og/site.json` declares
  `"card": "custom"`. The smoke's brand check reads the app root (not `/workspace`) and infers a
  "game/canvas" app from the Mapbox canvas — that is a false positive: Bazaar is a map directory, so
  `"type": "x:game"` and `public/x-banner.jpg` are deliberately omitted (the OG skill: non-games omit
  it). The two remaining BRAND WARNINGs are that heuristic, not missing work.
- Deal pricing is one module: `convex/lib/pricing.ts` (`priceFor`, `dealApplies`, `redemptionsLeft`)
  is imported by both the booking mutation and the buyer UI (`src/lib/deals.ts` wraps it as
  `priceItem`/`dealNote`), so a tile can never quote a price the server will not store. Live deals
  come from `api.deals.live` via `useShopDeals(slug)`; filter with `deal.live`, not `deal.active`.
- Bookings snapshot `unitPrice` / `listPrice` / `dealPct` at request time; seller requests and buyer
  bookings read those instead of recomputing, so an ended deal never rewrites an old request.
- Seller notifications go through `outboundMessages`: confirm/quote enqueues a row, the WhatsApp
  agent (`agents/`, port 12001) drains it and calls back `outbound.sent`/`outbound.failed`. A shop
  with no `sellerChannels` row stays queued with "Shop has no linked WhatsApp channel" — link one by
  registering the shop over the agent API (`POST /agent {op:"shop.create"}` with `x-agent-key:
  $BAZAAR_AGENT_KEY`) and claiming its code in `/seller/settings`. Check state with
  `npx convex data outboundMessages --limit 3`.
- Shops are invisible to buyers until an admin approves them in `/admin/shops`; `ADMIN_EMAILS` grants
  the role by email, so signing up with that address is the fastest way in on a dev deployment.

## Deals feed, offer tracking and price freshness

- **Surfaces.** `/deals` (`src/routes/deals.index.tsx`) is the buyer feed ("Live deals near you");
  `/deals/$id` (`src/routes/deals.$id.tsx`) is the page a seller pastes into a WhatsApp status; the map
  shell links to the feed (`Deals feed` chip, `Deals · n` filter). `OfferRow`
  (`src/components/offer-row.tsx`) renders one offer, `src/lib/offers.ts` holds the client types, and
  `convex/lib/offers.ts` holds the ranking and freshness rules the backend and UI share.
- **Item vs shop deals.** An item-scoped deal (`scope: "items"` + `itemIds`) headlines that item's
  price. A shop-wide deal has no headline item and is advertised "from ₦x" — `fromPrice`, the cheapest
  available item's discounted price. Do not fall back to the cheapest item as the headline: "Lace, 5
  yards — from ₦255" reads as a broken page.
- **Freshness.** `catalogItems.priceConfirmedAt` is the timestamp buyers see. `FRESH_DAYS = 7`; rows
  written before the field existed fall back to `updatedAt`. Agent item upserts and manual seller price
  patches set it. `/seller/catalog` shows a one-tap "Still ₦x?" (`seller.confirmPrice`) only when the
  price is already stale, so the prompt stays rare.
- **Tracking.** `offerEvents` rows (`view` | `chat` | `call` | `directions`, plus `source` =
  `deal` | `feed` | `shop`) are written through `useTrackOffer`/`useTrackChat` with the client
  `deviceId`. `events.forSeller` aggregates the last 7 days for the stats on `/seller/deals`.
- **Sharing.** `shareDeal` (`src/lib/share.ts`) prefers the native sheet and falls back to the
  clipboard with a toast. Crawler previews come from `loadDealMeta`, a `createServerFn` inside
  `deals.$id.tsx`; `src/lib/offers.server.ts` must stay out of the client bundle. `head` only sees
  loader data during SSR, so the tab title is also set in an effect.
- **Bots publish deals.** `POST /deals` accepts `itemNames?: string[]` (case-insensitive match against
  the shop catalog) and `minQty?`; `POST /agent` op `deal.end` retires one (`{ shopSlug, dealId }`).
  Auth is `x-bazaar-key` / `x-agent-key` as before.

## Business direction (settled with the owner)

**Bazaar is a live feed of local offers and prices, not a static directory.** The job it sells:
"what can I get near me, at what price, right now". The map is discovery, the price is the hook, and
the deals feed is the heartbeat — a deal expiring tonight is the only reason a buyer returns on
Tuesday. Static listings rot; offers stay fresh because sellers *want* to broadcast discounts.

### What it deliberately is not
- **No delivery, no deposits, no payment custody.** Those were the four things that made the original
  reservation framing operationally impossible (no-show cost, spoilage, rider supply, payment
  licensing). Paystack subaccounts only if deposits ever come back, never holding seller money.
- **No heavy KYC.** Local trust is enforced by proximity; the product verifies the *shop* and the
  *transaction*, never the person. Tiers: phone claim + address photo (kills price-bait), review
  rights unlocked by a redeemed counter code (kills review farming), two peer/three-buyer vouches
  (stand-in for a credit check). Government ID and registration papers are the wrong cost and signal.
- **No food in v1.** Perishables make a soft reservation worthless to the seller and drag in delivery,
  which is Chowdeck/GIG/Glovo's game. Food returns only alongside real logistics.

### The three hard problems, in order of danger
1. **Price freshness.** One stale price and the layer loses trust. Freshness must be a byproduct of
   what sellers already do: a WhatsApp pulse every few days ("Ankara still ₦12,000? ✅ / ✏️"), a
   visible `last confirmed` timestamp that sorts the feed and rewards fresh sellers with position, and
   a one-tap "price at shop was different" buyer report — simultaneously the data moat and moderation.
2. **Price opacity is cultural.** In Balogun/Mile 12 published prices are a competitive liability and
   buyers expect to haggle. Prices are approximate (bands, "from ₦X", a legitimate "ask" state);
   offers are precise. Discounts are advertising and sellers will maintain them.
3. **Density.** Structure horizontal (any vertical), but seed one dense cluster — a search that returns
   one result loses the buyer. Coverage is measured per geography × category, expanded by playbook.

### What the seller buys
A listing is free everywhere; they pay for reach and a reason to be chosen. North-star seller metric
is **WhatsApp clicks** (where Nigerian commerce actually closes). Products, in order: free boosted
offer for the first cohort → paid bundles priced for a market trader (₦2,000 / three days, not a
subscription) → category broadcast to buyers who opted into a category × LGA. Promotions are created
in chat, not in a form: seller texts the agent "lace 20% off till Sunday", agent drafts, seller taps
yes, it posts to the feed and their storefront. That is also the only catalog-freshness strategy that
survives real sellers.

### Reprioritisation
Invest: deals feed (countdown, caps, WhatsApp surfacing), shop page as a shareable link-in-bio
storefront, search/filters (open now, category, LGA, has a deal), price band + last-confirmed + buyer
price report, WhatsApp click tracking, boost placement.
De-emphasise: reservations as the hero action (now lead capture), bulk quote flows for
resellers/distributors, seller CRM depth, exact mandatory pricing, delivery/payments.

### Metrics and kill criterion
Coverage per category × LGA plus % shops with a price confirmed in 7 days; funnel search → shop page →
WhatsApp click (instrument before selling it); deal views → claims, and repeat use; seller retention
(second promotion inside 30 days unprompted); buyer price-mismatch reports per 100 listings.
Kill criterion: if 30 days into one cluster under 25% of shops refresh a price in a week, the freshness
loop is broken and traffic cannot fix it.

### Competitive frame
Not Jiji's traffic or Google's POIs — beat them on *what things cost today and what's on offer*,
especially open-air stalls that will never reach a map. Twelve months of price history is the asset a
distributor will eventually pay more for than a consumer will.

### Open decisions
1. First cluster: fabric/tailoring in Balogun/Yaba (high ticket, deposits already normal, repeat
   buyers) vs. one mixed LGA such as Yaba (proves horizontality early).
2. Does v1 sell promotion at all, or stay free until click data exists? Recommendation: free for the
   first cohort, sell from month two once a seller can be shown "47 views, 9 WhatsApp chats".
