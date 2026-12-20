#!/usr/bin/env node
/**
 * Drive the seller agent through a scripted WhatsApp conversation.
 *
 *   node scripts/wa-simulate.mjs --wa 2348011111111 --script register
 *   node scripts/wa-simulate.mjs --wa 2348011111111 --say "rice 4500"
 */

import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const base = flag("url", process.env.AGENT_URL ?? "http://127.0.0.1:12001");

function loadEnv() {
  if (process.env.BAZAAR_AGENT_KEY) return;
  try {
    const text = readFileSync(new URL("../.env", import.meta.url), "utf8");
    for (const line of text.split("\n")) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
    }
  } catch {
    // no .env: the server will reject the call, which is the point
  }
}
loadEnv();
const agentKey = process.env.BAZAAR_AGENT_KEY ?? "";
const waId = flag("wa", `sim${Date.now()}`);
const say = flag("say", null);
const script = flag("script", "register");

const REGISTER = [
  "hi",
  "yes",
  "Mama Nkechi Kitchen",
  "1",
  "1",
  "12 Commercial Ave, Yaba, Lagos",
  "8am to 7pm",
  "rice 4500, beans 3200, plantain 1200",
  "done",
  "skip",
  "PUBLISH",
];

const FOLLOW_UP = ["change rice to 4700", "add pepper 300", "sold out beans", "help"];

async function turn(text) {
  const res = await fetch(`${base}/simulate`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(agentKey ? { "x-agent-key": agentKey } : {}) },
    body: JSON.stringify({ waId, text }),
  });
  const data = await res.json();
  console.log(`\n👤 ${text}`);
  for (const reply of data.replies ?? []) console.log(`🤖 ${reply.replace(/\n/g, "\n   ")}`);
  if (!data.replies?.length) console.log("   (no reply)", JSON.stringify(data).slice(0, 200));
  return data;
}

const messages = say ? [say] : script === "followup" ? FOLLOW_UP : REGISTER;
let last = null;
for (const message of messages) last = await turn(message);

console.log(
  `\n── waId ${waId} · step ${last?.step} · status ${last?.status} · shop ${last?.shopId ?? "none"}`,
);
