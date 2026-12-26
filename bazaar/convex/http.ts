import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const http = httpRouter();

/**
 * POST /deals — a sheet, messaging bot or agent publishes a deal.
 * Body: { shopSlug, title, detail?, pct, endsAt, itemNames?, minQty? } (endsAt = epoch ms).
 * `itemNames` scopes the discount to named catalog items; omit it for a shop-wide deal.
 * Auth: `x-bazaar-key` must match the BAZAAR_WEBHOOK_KEY deployment env var.
 */
http.route({
  path: "/deals",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const expected = process.env.BAZAAR_WEBHOOK_KEY;
    if (!expected || request.headers.get("x-bazaar-key") !== expected) {
      return new Response("unauthorized", { status: 401 });
    }

    let body: {
      shopSlug?: string;
      title?: string;
      detail?: string;
      pct?: number;
      endsAt?: number;
      itemNames?: string[];
      minQty?: number;
    };
    try {
      body = await request.json();
    } catch {
      return new Response("invalid json", { status: 400 });
    }

    const { shopSlug, title, endsAt } = body;
    const pct = Number(body.pct);
    if (!shopSlug || !title || !Number.isFinite(pct) || !endsAt) {
      return Response.json({ error: "shopSlug, title, pct and endsAt are required" }, { status: 400 });
    }
    if (pct <= 0 || pct > 100) {
      return Response.json({ error: "pct must be between 1 and 100" }, { status: 400 });
    }

    try {
      const id = await ctx.runMutation(internal.deals.createFromWebhook, {
        shopSlug,
        title,
        detail: body.detail ?? "",
        pct,
        endsAt,
        ...(Array.isArray(body.itemNames) ? { itemNames: body.itemNames.map(String) } : {}),
        ...(Number.isFinite(Number(body.minQty)) ? { minQty: Number(body.minQty) } : {}),
      });
      return Response.json({ ok: true, id });
    } catch (error) {
      const message = error instanceof Error ? error.message : "failed";
      return Response.json({ error: message }, { status: 404 });
    }
  }),
});

/**
 * POST /agent — one RPC surface for the WhatsApp seller agent service.
 * Body: { op, args }. Auth: `x-agent-key` must match BAZAAR_AGENT_KEY.
 * Ops: context | touchChannel | inbound | outbound | session.save |
 *      shop.create | catalog.upsert | catalog.setAvailability | shop.publish |
 *      deal.end | outbound.claim | outbound.sent | outbound.failed
 */
http.route({
  path: "/agent",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const expected = process.env.BAZAAR_AGENT_KEY;
    if (!expected || request.headers.get("x-agent-key") !== expected) {
      return new Response("unauthorized", { status: 401 });
    }

    let body: { op?: string; args?: Record<string, unknown> };
    try {
      body = await request.json();
    } catch {
      return new Response("invalid json", { status: 400 });
    }

    const args = (body.args ?? {}) as Record<string, any>;
    const op = body.op;

    try {
      switch (op) {
        case "context":
          return Response.json(await ctx.runQuery(internal.agent.context, { waId: args.waId }));
        case "touchChannel":
          return Response.json(
            await ctx.runMutation(internal.agent.touchChannel, {
              waId: args.waId,
              phone: args.phone,
              displayName: args.displayName,
            }),
          );
        case "inbound":
          return Response.json(
            await ctx.runMutation(internal.agent.recordMessage, {
              waMessageId: args.waMessageId,
              waId: args.waId,
              direction: "in",
              type: args.type ?? "text",
              body: args.body,
            }),
          );
        case "outbound":
          return Response.json(
            await ctx.runMutation(internal.agent.recordMessage, {
              waMessageId: args.waMessageId,
              waId: args.waId,
              direction: "out",
              type: args.type ?? "text",
              body: args.body,
            }),
          );
        case "outbound.claim":
          return Response.json(
            await ctx.runMutation(internal.agent.claimOutboundMessages, {
              limit: args.limit ?? 10,
            }),
          );
        case "outbound.sent":
          return Response.json(
            await ctx.runMutation(internal.agent.outboundSent, {
              id: args.id,
              provider: args.provider ?? "unknown",
            }),
          );
        case "outbound.failed":
          return Response.json(
            await ctx.runMutation(internal.agent.outboundFailed, {
              id: args.id,
              error: args.error ?? "unknown error",
            }),
          );
        case "session.save":
          return Response.json(
            await ctx.runMutation(internal.agent.saveSession, {
              waId: args.waId,
              step: args.step,
              answers: args.answers ?? {},
              status: args.status ?? "active",
              turn: args.turn ?? 0,
              draftShopId: args.draftShopId,
            }),
          );
        case "shop.create":
          return Response.json(
            await ctx.runMutation(internal.agent.createDraftShop, {
              waId: args.waId,
              name: args.name,
              kind: args.kind,
              category: args.category,
              city: args.city,
              neighborhood: args.neighborhood ?? "",
              address: args.address ?? "",
              lat: args.lat,
              lng: args.lng,
              open: args.open ?? 8,
              close: args.close ?? 20,
              hours: args.hours,
              blurb: args.blurb ?? "",
              tags: args.tags ?? [],
            }),
          );
        case "catalog.upsert":
          return Response.json(
            await ctx.runMutation(internal.agent.upsertCatalog, {
              shopId: args.shopId,
              items: args.items ?? [],
            }),
          );
        case "catalog.setAvailability":
          return Response.json(
            await ctx.runMutation(internal.agent.setAvailability, {
              shopId: args.shopId,
              name: args.name,
              available: Boolean(args.available),
            }),
          );
        case "shop.purge":
          return Response.json(
            await ctx.runMutation(internal.agent.purgeWaShop, { shopId: args.shopId }),
          );
        case "deal.end":
          return Response.json(
            await ctx.runMutation(internal.deals.endFromWebhook, {
              shopSlug: args.shopSlug,
              dealId: args.dealId,
            }),
          );
        case "shop.publish":
          return Response.json(
            await ctx.runMutation(internal.agent.publishShop, { shopId: args.shopId }),
          );
        default:
          return Response.json({ error: `unknown op: ${op}` }, { status: 400 });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "failed";
      return Response.json({ error: message }, { status: 400 });
    }
  }),
});

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "content-type",
};

/** GET /catalog?shopId=… — public read of a shop's live catalog. */
http.route({
  path: "/catalog",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const params = new URL(request.url).searchParams;
    const slug = params.get("slug");
    let shopId = params.get("shopId") as Id<"shops"> | null;
    if (!shopId && slug) {
      const shop = await ctx.runQuery(internal.agent.shopBySlug, { slug });
      shopId = shop?._id ?? null;
    }
    if (!shopId) return Response.json({ error: "shopId or slug required" }, { status: 400, headers: CORS });
    const shop = await ctx.runQuery(internal.agent.shopById, { shopId });
    if (!shop || shop.status !== "approved") {
      return Response.json({ error: "shop not found" }, { status: 404, headers: CORS });
    }
    const items = await ctx.runQuery(api.agent.catalog, { shopId });
    return Response.json(
      {
        items: items.map((item) => ({
          name: item.name,
          price: item.price,
          currency: item.currency,
          unit: item.unit ?? null,
          category: item.category ?? null,
          description: item.description ?? null,
          stock: item.stock ?? null,
          available: item.available,
          source: item.source,
        })),
      },
      { headers: CORS },
    );
  }),
});

http.route({
  path: "/catalog",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: CORS })),
});

export default http;
