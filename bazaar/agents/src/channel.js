/**
 * Outbound WhatsApp. Three modes, chosen by which credentials exist:
 *   graph    — Meta Cloud API directly (needs WHATSAPP_PHONE_NUMBER_ID + WHATSAPP_TOKEN)
 *   composio — Composio tool execution (needs COMPOSIO_API_KEY + connected account)
 *   console  — dev/simulator: replies are logged, not sent
 */

const graphId = process.env.WHATSAPP_PHONE_NUMBER_ID ?? "";
const graphToken = process.env.WHATSAPP_TOKEN ?? "";
const composioKey = process.env.COMPOSIO_API_KEY ?? "";
const composioAccount = process.env.COMPOSIO_WHATSAPP_CONNECTED_ACCOUNT_ID ?? "";
const composioUser = process.env.COMPOSIO_USER_ID ?? "bazaar-sellers";
const composioTool = process.env.COMPOSIO_SEND_TOOL ?? "WHATSAPP_SEND_MESSAGE";

export function channelMode() {
  if (graphId && graphToken) return "graph";
  if (composioKey && composioAccount) return "composio";
  return "console";
}

export function channelStatus() {
  return {
    mode: channelMode(),
    graph: Boolean(graphId && graphToken),
    composio: Boolean(composioKey && composioAccount),
  };
}

async function sendViaGraph(to, text) {
  const res = await fetch(`https://graph.facebook.com/v21.0/${graphId}/messages`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${graphToken}` },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body: text } }),
  });
  if (!res.ok) throw new Error(`graph ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function sendViaComposio(to, text) {
  const res = await fetch(`https://backend.composio.dev/api/v3/tools/execute/${composioTool}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": composioKey },
    body: JSON.stringify({
      user_id: composioUser,
      connected_account_id: composioAccount,
      arguments: { recipient_phone_number: to, text },
    }),
  });
  if (!res.ok) throw new Error(`composio ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

export async function sendText(to, text) {
  const mode = channelMode();
  if (mode === "console") {
    console.log(`[wa:out → ${to}] ${text.replace(/\n/g, " ⏎ ")}`);
    return { mode, ok: true };
  }
  try {
    if (mode === "graph") await sendViaGraph(to, text);
    else await sendViaComposio(to, text);
    return { mode, ok: true };
  } catch (error) {
    console.error(`[wa:out failed via ${mode}]`, error.message);
    return { mode, ok: false, error: error.message };
  }
}
