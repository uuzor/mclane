/** TokenRouter chat completions (OpenAI-compatible). Cheap model, JSON-first. */

const base = (process.env.TOKENROUTER_BASE_URL ?? "https://api.tokenrouter.com/v1").replace(
  /\/+$/,
  "",
);
const key = process.env.TOKENROUTER_API_KEY ?? "";
const model = process.env.TOKENROUTER_MODEL ?? "deepseek/deepseek-v4.1-flash-1214-free";

export const modelId = model;

function stripFences(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return (fenced ? fenced[1] : text).trim();
}

export async function chatText(system, user, { maxTokens = 300 } = {}) {
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      max_tokens: maxTokens,
      temperature: 0.2,
    }),
  });
  if (!res.ok) throw new Error(`tokenrouter ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return (data.choices?.[0]?.message?.content ?? "").trim();
}

/** Returns parsed JSON, or null when the model did not produce any. */
export async function chatJSON(system, user, opts) {
  const raw = await chatText(
    `${system}\nReply with JSON only. No prose, no code fences.`,
    user,
    opts,
  );
  try {
    return JSON.parse(stripFences(raw));
  } catch {
    return null;
  }
}
