/**
 * Photo and video understanding through Gemini. Returns catalog candidates, never
 * prices we trust blindly — the seller confirms them.
 */

const key = process.env.GEMINI_API_KEY ?? "";
const model = process.env.GEMINI_MODEL ?? "gemini-flash-latest";
const endpoint = "https://generativelanguage.googleapis.com/v1beta/models";
const MAX_INLINE_BYTES = 18 * 1024 * 1024;

const PROMPT = `You are reading a photo or short video of a small shop for a directory app.
Return JSON: {"shopType": string, "items": [{"name": string, "price": number|null, "unit": string|null, "category": string|null}],
"hoursSign": string|null, "notes": string}.
Rules: only include items you can actually see or read. Copy prices exactly as shown, digits only
(no currency symbol); use null when a price is not visible. Keep names short (2-4 words) and in
English. Never invent products. notes is one short sentence about the shop.`;

export async function analyzeMedia({ buffer, mime, kind }) {
  if (!key) return { error: "GEMINI_API_KEY not set" };
  if (!buffer?.byteLength) return { error: "empty media" };
  if (buffer.byteLength > MAX_INLINE_BYTES) {
    return { error: `media too large for inline analysis (${buffer.byteLength} bytes)` };
  }

  const body = {
    contents: [
      {
        parts: [
          { text: PROMPT },
          { inline_data: { mime_type: mime ?? (kind === "video" ? "video/mp4" : "image/jpeg"), data: buffer.toString("base64") } },
        ],
      },
    ],
    generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
  };

  const response = await fetch(`${endpoint}/${model}:generateContent?key=${key}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) return { error: `gemini ${response.status}: ${(await response.text()).slice(0, 160)}` };

  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  try {
    const parsed = JSON.parse(text.replace(/```(?:json)?/g, "").trim());
    return {
      shopType: parsed.shopType ?? null,
      items: (parsed.items ?? []).filter((item) => item?.name),
      hoursSign: parsed.hoursSign ?? null,
      notes: parsed.notes ?? "",
      bytes: buffer.byteLength,
    };
  } catch {
    return { error: "gemini returned unparseable JSON", raw: text.slice(0, 200) };
  }
}
