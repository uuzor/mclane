/**
 * WhatsApp seller agent service.
 *
 *   POST /simulate            local harness: { waId, text } → replies (no WhatsApp needed)
 *   POST /outbound/drain      push one batch of queued seller messages out now
 *   POST /webhooks/composio   Composio trigger ingress
 *   GET  /webhooks/whatsapp   Meta webhook verification
 *   POST /webhooks/whatsapp   Meta Cloud API ingress
 *   GET  /health
 */

import { createServer } from "node:http";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
for (const file of [join(here, "..", ".env"), join(here, "..", "..", ".env")]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
}

const { runTurn } = await import("./src/workflow.js");
const { sendText, channelStatus } = await import("./src/channel.js");
const { drainOutbound, startOutboundLoop } = await import("./src/outbound.js");
const { rpc } = await import("./src/convex.js");
const { modelId } = await import("./src/llm.js");

const port = Number(process.env.MASTRA_PORT ?? 12001);
const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN ?? "";
const appSecret = process.env.WHATSAPP_APP_SECRET ?? "";
const agentKey = process.env.BAZAAR_AGENT_KEY ?? "";
const graphToken = process.env.WHATSAPP_TOKEN ?? "";
const seen = new Set();

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

/** Requests from this machine (the dev harness, curl) bypass the shared secret. */
function isLocal(req) {
  const addr = req.socket.remoteAddress ?? "";
  return addr === "127.0.0.1" || addr === "::1" || addr === "::ffff:127.0.0.1";
}

function keyOk(req) {
  if (!agentKey) return isLocal(req);
  const given = req.headers["x-agent-key"] ?? "";
  const a = Buffer.from(String(given));
  const b = Buffer.from(agentKey);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Meta signs the raw body with the app secret; unsigned traffic is refused in public deployments. */
function signatureOk(req, raw) {
  const header = req.headers["x-hub-signature-256"];
  if (!appSecret) return isLocal(req);
  if (!header || typeof header !== "string" || !header.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(raw, "utf8").digest("hex");
  const given = header.slice(7);
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function json(res, status, payload) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(payload));
}

/** Download a Meta media object to bytes (needs a token). */
async function downloadMetaMedia(mediaId) {
  const meta = await fetch(`https://graph.facebook.com/v21.0/${mediaId}`, {
    headers: { authorization: `Bearer ${graphToken}` },
  });
  if (!meta.ok) throw new Error(`media lookup ${meta.status}`);
  const { url, mime_type: mime } = await meta.json();
  const file = await fetch(url, { headers: { authorization: `Bearer ${graphToken}` } });
  if (!file.ok) throw new Error(`media download ${file.status}`);
  return { buffer: Buffer.from(await file.arrayBuffer()), mime };
}

async function handleTurn(input, { send = false } = {}) {
  const waMessageId = input.waMessageId ?? `sim.${input.waId}.${Date.now()}`;
  if (seen.has(waMessageId)) return { replies: [], duplicate: true };
  seen.add(waMessageId);

  const recorded = await rpc("inbound", {
    waMessageId,
    waId: input.waId,
    type: input.type ?? "text",
    body: input.text,
  });
  if (recorded?.duplicate) return { replies: [], duplicate: true };

  const result = await runTurn(input);

  for (const [index, reply] of result.replies.entries()) {
    if (send) await sendText(input.waId, reply);
    await rpc("outbound", {
      waMessageId: `${waMessageId}.out.${index}`,
      waId: input.waId,
      type: "text",
      body: reply,
    });
  }
  return result;
}

function normalizeMeta(body) {
  const value = body?.entry?.[0]?.changes?.[0]?.value;
  const message = value?.messages?.[0];
  if (!message) return null;
  const mediaId =
    message.image?.id ?? message.audio?.id ?? message.video?.id ?? message.document?.id ?? null;
  return {
    waId: message.from,
    waMessageId: message.id,
    type: message.type,
    text:
      message.text?.body ??
      message.button?.text ??
      message.interactive?.button_reply?.title ??
      "",
    mediaId,
    mime: message.image?.mime_type ?? message.audio?.mime_type ?? message.video?.mime_type,
    lat: message.location?.latitude,
    lng: message.location?.longitude,
    displayName: value?.contacts?.[0]?.profile?.name,
  };
}

function normalizeComposio(body) {
  const data = body?.data ?? body?.payload ?? body;
  const message = data?.message ?? data?.messages?.[0] ?? data?.data?.message ?? null;
  const waId = message?.from ?? message?.sender ?? data?.from ?? body?.user_id;
  if (!waId) return null;
  return {
    waId: String(waId),
    waMessageId: String(message?.id ?? body?.id ?? `comp.${Date.now()}`),
    type: message?.type ?? (message?.text ? "text" : "text"),
    text: message?.text?.body ?? message?.text ?? "",
    mediaUrl: message?.media?.url ?? message?.image?.link ?? message?.audio?.link,
    mime: message?.media?.mime_type,
  };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);

  try {
    if (req.method === "GET" && url.pathname === "/health") {
      return json(res, 200, { ok: true, model: modelId, channel: channelStatus() });
    }

    if (req.method === "GET" && url.pathname === "/webhooks/whatsapp") {
      const mode = url.searchParams.get("hub.mode");
      const token = url.searchParams.get("hub.verify_token");
      const challenge = url.searchParams.get("hub.challenge");
      if (mode === "subscribe" && verifyToken && token === verifyToken) {
        res.writeHead(200, { "content-type": "text/plain" });
        return res.end(challenge ?? "");
      }
      return json(res, 403, { error: "verification failed" });
    }

    if (req.method === "POST" && url.pathname === "/simulate") {
      if (!keyOk(req)) return json(res, 401, { error: "unauthorized" });
      const body = JSON.parse(await readBody(req));
      const result = await handleTurn(body, { send: false });
      return json(res, 200, result);
    }

    if (req.method === "POST" && url.pathname === "/outbound/drain") {
      if (!keyOk(req)) return json(res, 401, { error: "unauthorized" });
      const body = await readBody(req).catch(() => "{}");
      const limit = Number(JSON.parse(body || "{}").limit ?? 10);
      return json(res, 200, await drainOutbound(limit));
    }

    if (req.method === "POST" && url.pathname === "/webhooks/whatsapp") {
      const raw = await readBody(req);
      if (!signatureOk(req, raw)) {
        console.warn("[meta] rejected unsigned webhook");
        return json(res, 401, { error: "unauthorized" });
      }
      const body = JSON.parse(raw);
      const input = normalizeMeta(body);
      json(res, 200, { received: true });
      if (!input) return;
      if (input.mediaId && graphToken) {
        try {
          const media = await downloadMetaMedia(input.mediaId);
          input.mediaBase64 = media.buffer.toString("base64");
          input.mime = media.mime ?? input.mime;
          input.type = input.type === "document" ? "image" : input.type;
        } catch (error) {
          console.error("[meta media]", error.message);
        }
      }
      handleTurn(input, { send: true }).catch((error) => console.error("[turn]", error.message));
      return;
    }

    if (req.method === "POST" && url.pathname === "/webhooks/composio") {
      if (!keyOk(req)) return json(res, 401, { error: "unauthorized" });
      const body = JSON.parse(await readBody(req));
      const input = normalizeComposio(body);
      json(res, 200, { received: true });
      if (!input) return;
      handleTurn(input, { send: true }).catch((error) => console.error("[turn]", error.message));
      return;
    }

    return json(res, 404, { error: "not found" });
  } catch (error) {
    console.error("[server]", error);
    return json(res, 500, { error: error.message });
  }
});

server.listen(port, "0.0.0.0", () => {
  const channel = channelStatus();
  console.log(`[agent] listening on :${port} · model ${modelId} · outbound ${channel.mode}`);
  if (process.env.OUTBOUND_POLL === "off") {
    console.log("[outbound] polling off — POST /outbound/drain to send by hand");
    return;
  }
  startOutboundLoop();
  console.log("[outbound] polling queued seller messages");
});
