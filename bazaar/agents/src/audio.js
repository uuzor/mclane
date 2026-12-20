/** Voice notes to text through AssemblyAI. */

const key = process.env.ASSEMBLYAI_API_KEY ?? "";
const base = "https://api.assemblyai.com/v2";

export async function transcribe({ buffer }) {
  if (!key) return { error: "ASSEMBLYAI_API_KEY not set" };
  if (!buffer?.byteLength) return { error: "empty audio" };
  const bytes = buffer;

  const upload = await fetch(`${base}/upload`, {
    method: "POST",
    headers: { authorization: key, "content-type": "application/octet-stream" },
    body: bytes,
  });
  if (!upload.ok) return { error: `assemblyai upload ${upload.status}` };
  const { upload_url: uploadUrl } = await upload.json();

  const created = await fetch(`${base}/transcript`, {
    method: "POST",
    headers: { authorization: key, "content-type": "application/json" },
    body: JSON.stringify({ audio_url: uploadUrl, language_detection: true }),
  });
  if (!created.ok) return { error: `assemblyai submit ${created.status}` };
  const { id } = await created.json();

  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const poll = await fetch(`${base}/transcript/${id}`, { headers: { authorization: key } });
    const data = await poll.json();
    if (data.status === "completed") return { text: data.text ?? "", language: data.language_code };
    if (data.status === "error") return { error: data.error ?? "transcription failed" };
  }
  return { error: "transcription timed out" };
}
