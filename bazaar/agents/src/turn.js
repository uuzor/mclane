/** One WhatsApp turn: load state, decide what the message means, apply it, reply. */

import { rpc } from "./convex.js";
import { chatJSON } from "./llm.js";
import * as R from "./registration.js";
import { analyzeMedia } from "./vision.js";
import { transcribe } from "./audio.js";

const PUBLIC_BASE = (
  process.env.PUBLIC_APP_URL ?? "https://work-1-lazqqodiucrqnouo.prod-runtime.all-hands.dev"
).replace(/\/+$/, "");

async function mediaBuffer(input) {
  if (input.mediaBase64) return Buffer.from(input.mediaBase64, "base64");
  if (!input.mediaUrl) return null;
  const res = await fetch(input.mediaUrl);
  if (!res.ok) throw new Error(`media fetch ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const CATEGORY_TAGS = {
  food: ["food", "cooked"],
  grocery: ["fresh", "provisions"],
  bakery: ["bakery", "bread"],
  fashion: ["fashion", "clothing"],
  beauty: ["beauty", "cosmetics"],
  home: ["home", "household"],
  electronics: ["electronics", "gadgets"],
};

const HELP = [
  "I can keep your catalog current. Try:",
  "• add plantain 1200",
  "• change rice to 4500",
  "• sold out bread",
  "• restock bread",
  "• send a voice note or a price-list photo",
  "",
  "Reply PUBLISH when a draft is ready, or open the dashboard to edit everything.",
].join("\n");

export async function loadTurn(input) {
  const ctx = await rpc("context", { waId: input.waId });
  await rpc("touchChannel", {
    waId: input.waId,
    phone: input.phone,
    displayName: input.displayName,
  });
  return { input, ctx };
}

function isRegistering(session) {
  return Boolean(session && (session.status === "active" || session.status === "draft_ready"));
}

function reask(step, answers, text) {
  return { reply: text ?? R.QUESTIONS[step], step, answers };
}

async function extractItems(text) {
  const direct = R.parseItems(text);
  if (direct.length) return direct;
  if (text.trim().length < 4) return [];
  const parsed = await chatJSON(
    "You turn a shop owner's sentence into catalog items.",
    `Message: "${text}"\nReturn {"items":[{"name":string,"price":number|null,"unit":string|null,"category":string|null,"stock":number|null}]} using only items, prices, categories and counts the message states. Use null when the message does not say.`,
    { maxTokens: 300 },
  );
  return (parsed?.items ?? []).filter((item) => item?.name);
}

function mergeItems(existing = [], incoming = []) {
  const byName = new Map(existing.map((item) => [item.name.toLowerCase(), item]));
  for (const item of incoming) byName.set(item.name.toLowerCase(), { ...item });
  return [...byName.values()];
}

async function handleRegistration({ input, ctx }) {
  const session = ctx.session;
  const step = session.step;
  const answers = { ...(session.answers ?? {}) };
  const text = String(input.text ?? "").trim();

  switch (step) {
    case "consent": {
      if (!R.parseConsent(text)) return reask(step, answers);
      return { reply: R.QUESTIONS.name, step: "name", answers };
    }
    case "name": {
      if (text.length < 2) return reask(step, answers, "I need a name — what do customers call the shop?");
      answers.name = text.slice(0, 60);
      return { reply: R.QUESTIONS.kind, step: "kind", answers };
    }
    case "kind": {
      const kind = R.parseKind(text);
      if (!kind) return reask(step, answers, "Pick one: 1 shop, 2 reseller, 3 supplier, 4 distributor.");
      answers.kind = kind;
      return { reply: R.QUESTIONS.category, step: "category", answers };
    }
    case "category": {
      const category = R.parseCategory(text);
      if (!category) return reask(step, answers);
      answers.category = category;
      return { reply: R.QUESTIONS.place, step: "place", answers };
    }
    case "place": {
      if (!text && !input.lat) return reask(step, answers);
      const place = R.parsePlace(text, input.lat ? { lat: input.lat, lng: input.lng } : null);
      answers.place = { ...place, lat: input.lat ?? null, lng: input.lng ?? null };
      return { reply: R.QUESTIONS.hours, step: "hours", answers };
    }
    case "hours": {
      const hours = R.parseHours(text);
      if (!hours) {
        return reask(step, answers, 'I need both times, like "8am to 7pm" — or say "24 hours".');
      }
      answers.hours = hours;
      return { reply: R.QUESTIONS.offer, step: "offer", answers };
    }
    case "offer": {
      const items = await extractItems(text);
      if (items.length) answers.items = mergeItems(answers.items, items);
      answers.offerText = text.slice(0, 400);
      const ack = items.length
        ? `Got ${items.length} item${items.length === 1 ? "" : "s"}.`
        : "Got it.";
      return { reply: `${ack}\n\n${R.QUESTIONS.photos}`, step: "photos", answers };
    }
    case "photos": {
      if (/^(skip|done|next|no more|that'?s all)\b/i.test(text)) {
        return { reply: R.QUESTIONS.video, step: "video", answers };
      }
      return reask(step, answers, "Send the photos as images, or reply DONE to move on.");
    }
    case "video": {
      return { reply: R.QUESTIONS.confirm, step: "confirm", answers, createDraft: true };
    }
    case "confirm": {
      const choice = R.parseConfirm(text);
      if (choice === "publish") return { reply: "", step: "confirm", answers, publish: true };
      if (choice === "edit") {
        return { reply: "No problem — what's the shop name?", step: "name", answers };
      }
      return reask(step, answers);
    }
    default:
      return { reply: R.QUESTIONS.consent, step: "consent", answers };
  }
}

async function handleMedia({ input, ctx }) {
  const kind = input.type === "video" ? "video" : "photo";
  let buffer = null;
  try {
    buffer = await mediaBuffer(input);
  } catch (error) {
    return { reply: `I couldn't open that ${kind} (${error.message}).`, step: ctx.session?.step ?? "consent", answers: {} };
  }
  const analysis = buffer
    ? await analyzeMedia({ buffer, mime: input.mime, kind })
    : { error: "no media" };
  const session = ctx.session;
  const shop = ctx.shop;
  const items = (analysis.items ?? [])
    .filter((item) => Number.isFinite(item.price) && item.price > 0)
    .map((item) => ({
      name: item.name,
      price: item.price,
      unit: item.unit ?? undefined,
      category: item.category ?? undefined,
      stock: Number.isFinite(item.stock) ? item.stock : undefined,
    }));

  if (shop) {
    if (analysis.error) {
      return { reply: `I couldn't read that ${kind} (${analysis.error}). Try another one?`, step: "command", answers: {} };
    }
    if (items.length) {
      await rpc("catalog.upsert", {
        shopId: shop._id,
        items: items.map((item) => ({ ...item, source: kind })),
      });
    }
    const seen = (analysis.items ?? []).length;
    return {
      reply: items.length
        ? `Added or updated ${items.length} priced item${items.length === 1 ? "" : "s"} from your ${kind}. Anything else?`
        : seen
          ? `I saw ${seen} item${seen === 1 ? "" : "s"} but no readable prices. Tell me the prices and I'll add them.`
          : `Thanks — I couldn't pick out items from that ${kind}.`,
      step: "command",
      answers: {},
      catalogItems: items,
    };
  }

  if (!isRegistering(session)) {
    return { reply: "Reply YES to register your shop first, then I can read photos and videos.", step: "consent", answers: {} };
  }

  const answers = { ...(session.answers ?? {}) };

  if (session.step === "video" && input.type === "video") {
    answers.video = true;
    if (analysis.hoursSign && !answers.hours) answers.hours = { label: analysis.hoursSign };
    return { reply: R.QUESTIONS.confirm, step: "confirm", answers, createDraft: true };
  }

  if (session.step === "photos" && input.type === "image") {
    answers.photos = (answers.photos ?? 0) + 1;
    if (items.length) answers.items = mergeItems(answers.items, items);
    if (answers.photos >= 3) return { reply: R.QUESTIONS.video, step: "video", answers };
    return {
      reply: `Photo ${answers.photos} saved. Send ${3 - answers.photos} more, or reply DONE.`,
      step: "photos",
      answers,
    };
  }

  if (session.step === "offer") {
    if (items.length) {
      answers.items = mergeItems(answers.items, items);
      return { reply: R.QUESTIONS.photos, step: "photos", answers };
    }
    return {
      reply: "I couldn't read prices from that. Type them (e.g. \"rice 4500\") or send a clearer photo.",
      step: "offer",
      answers,
    };
  }

  return reask(session.step, answers, "Noted — carry on with the question above.");
}

async function handleCommand({ input, ctx }) {
  const shop = ctx.shop;
  const text = String(input.text ?? "").trim();

  if (!shop) {
    // A published session whose shop is gone (deleted, or a fresh number) still has to
    // answer YES, so route the consent through here instead of dead-ending on a question.
    if (R.parseConsent(text)) return { reply: R.QUESTIONS.name, step: "name", answers: {}, reset: true };
    return { reply: R.QUESTIONS.consent, step: "consent", answers: {}, reset: true };
  }

  if (/^(help|menu|hi|hello|hey)\b/i.test(text)) {
    return { reply: HELP, step: "command", answers: {} };
  }
  if (/^(publish|go live|make it live)\b/i.test(text)) {
    return { reply: "", step: "command", answers: {}, publish: true };
  }

  const soldOut = /^(sold out|out of stock|finished)\s+(.+)/i.exec(text);
  if (soldOut) {
    const name = soldOut[2].trim();
    const result = await rpc("catalog.setAvailability", { shopId: shop._id, name, available: false });
    return {
      reply: result.found ? `Marked ${name} as sold out.` : `I don't have "${name}" in your catalog yet.`,
      step: "command",
      answers: {},
    };
  }
  const restock = /^(restock|back in stock|available)\s+(.+)/i.exec(text);
  if (restock) {
    const name = restock[2].trim();
    const result = await rpc("catalog.setAvailability", { shopId: shop._id, name, available: true });
    return {
      reply: result.found ? `${name} is back in stock.` : `I don't have "${name}" in your catalog yet.`,
      step: "command",
      answers: {},
    };
  }

  const explicit =
    /^(?:change|update|set|make)\s+(.+?)\s+(?:to|at|is|now|for)\s+(?:₦|ngn|naira)?\s*(\d[\d,]*)/i.exec(
      text,
    ) ??
    /^(?:add|sell|stock|new)\s+(.+?)\s+(?:for|at|-|–|:)?\s*(?:₦|ngn|naira)?\s*(\d[\d,]*)/i.exec(
      text,
    );
  if (explicit) {
    const name = explicit[1].replace(/\s+/g, " ").trim();
    const price = Number(explicit[2].replace(/,/g, ""));
    if (!name || !Number.isFinite(price) || price <= 0) {
      return { reply: "Send an item and a price, like \"plantain 1200\".", step: "command", answers: {} };
    }
    const result = await rpc("catalog.upsert", {
      shopId: shop._id,
      items: [
        {
          name,
          price,
          unit: "",
          source: input.type === "audio" ? "voice" : "manual",
        },
      ],
    });
    return {
      reply: result.created
        ? `Added ${name} at ${price}.`
        : `${name} is now ${price}.`,
      step: "command",
      answers: {},
    };
  }

  const items = await extractItems(text);
  if (!items.length) {
    const parsed = await chatJSON(
      "You are a shop assistant that only understands catalog changes.",
      `Message: "${text}"\nIf it is a greeting or unclear, return {"op":"unknown"}. If it adds or reprices items, return {"op":"items","items":[{"name":string,"price":number}]}.`,
      { maxTokens: 200 },
    );
    if (!parsed || parsed.op !== "items" || !parsed.items?.length) {
      return { reply: `I didn't catch an item and a price there.\n\n${HELP}`, step: "command", answers: {} };
    }
    items.push(...parsed.items);
  }

  const priced = items.filter((item) => Number.isFinite(item.price) && item.price > 0);
  if (!priced.length) {
    return { reply: "Send each item with a price, like \"plantain 1200\".", step: "command", answers: {} };
  }

  const result = await rpc("catalog.upsert", {
    shopId: shop._id,
    items: priced.map((item) => ({
      ...item,
      source: input.type === "audio" ? "voice" : "manual",
    })),
  });
  const names = priced.map((item) => `${item.name} ${item.price}`).join(", ");
  return {
    reply: `Updated ${names}${result.created ? ` · ${result.created} new` : ""}. Your shop page shows it now.`,
    step: "command",
    answers: {},
  };
}

export async function decide({ input, ctx }) {
  if (input.type === "audio" && (input.mediaUrl || input.mediaBase64)) {
    const buffer = await mediaBuffer(input).catch(() => null);
    const result = buffer ? await transcribe({ buffer }) : { error: "no audio" };
    if (result.error) {
      return { reply: `I couldn't listen to that voice note (${result.error}). Type it instead?`, step: ctx.session?.step ?? "consent", answers: ctx.session?.answers ?? {} };
    }
    const asText = { ...input, type: "text", text: result.text };
    const next = isRegistering(ctx.session)
      ? await handleRegistration({ input: asText, ctx })
      : await handleCommand({ input: asText, ctx });
    return { ...next, transcript: result.text };
  }

  if ((input.mediaUrl || input.mediaBase64) && (input.type === "image" || input.type === "video")) {
    return handleMedia({ input, ctx });
  }

  return isRegistering(ctx.session)
    ? handleRegistration({ input, ctx })
    : handleCommand({ input, ctx });
}

export async function applyTurn({ input, ctx, plan }) {
  const session = ctx.session;
  const answers = plan.answers ?? {};
  const replies = [];
  let shopId = ctx.shop?._id ?? ctx.draftShop?._id;
  let shopSlug = ctx.shop?.slug;

  if (plan.publish && !shopId) {
    await rpc("session.save", {
      waId: input.waId,
      step: "name",
      answers: {},
      status: "active",
      turn: (session?.turn ?? 0) + 1,
    });
    return {
      replies: ["I couldn't find that draft any more — let's set it up again. What's the shop called?"],
      step: "name",
      status: "active",
      shopId: null,
      shopSlug: null,
      transcript: plan.transcript ?? null,
    };
  }

  if (plan.createDraft && !shopId) {
    const place = answers.place ?? { address: "", neighborhood: "", city: "lagos" };
    const created = await rpc("shop.create", {
      waId: input.waId,
      name: answers.name ?? "New shop",
      kind: answers.kind ?? "shop",
      category: answers.category ?? "food",
      city: place.city ?? "lagos",
      neighborhood: place.neighborhood ?? "",
      address: place.address ?? "",
      lat: place.lat ?? undefined,
      lng: place.lng ?? undefined,
      open: answers.hours?.open ?? 8,
      close: answers.hours?.close ?? 20,
      hours: answers.hours?.label,
      blurb: draftBlurb(answers),
      tags: CATEGORY_TAGS[answers.category ?? "food"] ?? [],
    });
    shopId = created.shopId;
    shopSlug = created.slug;
    if (created.claimCode) answers.claimCode = created.claimCode;

    const items = (answers.items ?? []).filter((item) => Number.isFinite(item.price) && item.price > 0);
    if (items.length) {
      await rpc("catalog.upsert", {
        shopId,
        items: items.map((item) => ({ ...item, source: "manual" })),
      });
    }
    replies.push(`${R.summary(answers, items.length)}\n\n${PUBLIC_BASE}/shop/${shopSlug}`);
  }

  if (plan.catalogItems?.length && shopId && !plan.createDraft) {
    // already written in handleMedia; nothing to do
  }

  if (plan.publish && shopId) {
    const published = await rpc("shop.publish", { shopId });
    const code = answers.claimCode ? `\n\nDashboard code: ${answers.claimCode} — sign in at ${PUBLIC_BASE}/seller and enter it to manage this shop on the web.` : "";
    replies.push(
      `${published.name} is submitted 🎉 A reviewer takes a quick look, usually the same day, and we message you when it is live.\n\nYou can keep adding items and photos meanwhile — manage it at ${PUBLIC_BASE}/seller${code}`,
    );
  } else if (plan.reply) {
    replies.unshift(plan.reply);
  }

  const status = plan.reset
    ? "active"
    : plan.publish
      ? "published"
      : plan.createDraft
        ? "draft_ready"
        : (session?.status ?? "active");

  await rpc("session.save", {
    waId: input.waId,
    step: plan.step ?? session?.step ?? "consent",
    answers: plan.reset ? answers : { ...(session?.answers ?? {}), ...answers },
    turn: (session?.turn ?? 0) + 1,
    draftShopId: plan.reset ? undefined : shopId,
  });

  return {
    replies: replies.filter(Boolean),
    step: plan.step ?? session?.step ?? "consent",
    status,
    shopId: shopId ?? null,
    shopSlug: shopSlug ?? null,
    transcript: plan.transcript ?? null,
  };
}

/** "charger 3500, earbuds 12000" reads badly on the shop page; list the goods instead. */
function draftBlurb(answers) {
  const names = (answers.items ?? [])
    .map((item) => item.name)
    .filter(Boolean)
    .slice(0, 4);
  if (names.length) return names.join(", ").slice(0, 140);
  return (answers.offerText ?? "").replace(/\d[\d,.]*/g, "").replace(/\s{2,}/g, " ").trim().slice(0, 140);
}
