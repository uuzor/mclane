/**
 * Drains `outboundMessages`: seller replies, quotes and status notices that the
 * dashboard queued. Each row is sent on the channel of the shop that owns it, and
 * the result is reported back so the seller sees "sent" or the reason it failed.
 */

import { channelMode, sendText } from "./channel.js";
import { rpc } from "./convex.js";

let draining = false;

export async function drainOutbound(limit = 10) {
  if (draining) return { skipped: true, sent: 0, failed: 0 };
  draining = true;
  let sent = 0;
  let failed = 0;
  try {
    const batch = (await rpc("outbound.claim", { limit })) ?? [];
    for (const row of batch) {
      if (!row.from) {
        await rpc("outbound.failed", {
          id: row.id,
          error: "Shop has no linked WhatsApp channel — send the claim code from settings",
        });
        failed += 1;
        continue;
      }
      const result = await sendText(row.to, row.body);
      if (result.ok) {
        await rpc("outbound.sent", { id: row.id, provider: result.mode ?? channelMode() });
        sent += 1;
      } else {
        await rpc("outbound.failed", { id: row.id, error: result.error ?? "send failed" });
        failed += 1;
      }
    }
    return { skipped: false, sent, failed, claimed: batch.length };
  } finally {
    draining = false;
  }
}

/** Poll every `intervalMs` so a seller's reply leaves without a second click. */
export function startOutboundLoop(intervalMs = Number(process.env.OUTBOUND_POLL_MS ?? 15_000)) {
  const timer = setInterval(() => {
    drainOutbound().catch((error) => console.error("[outbound] drain failed:", error.message));
  }, Math.max(2_000, intervalMs));
  timer.unref?.();
  return timer;
}
