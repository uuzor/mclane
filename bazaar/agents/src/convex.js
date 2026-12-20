/** Convex RPC client for the `/agent` HTTP action. */

const site = (process.env.CONVEX_SITE_URL ?? "https://helpful-nightingale-562.convex.site").replace(
  /\/+$/,
  "",
);
const key = process.env.BAZAAR_AGENT_KEY ?? "";

export async function rpc(op, args = {}) {
  const res = await fetch(`${site}/agent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-agent-key": key },
    body: JSON.stringify({ op, args }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`convex ${op} failed ${res.status}: ${text.slice(0, 240)}`);
  return text ? JSON.parse(text) : null;
}
