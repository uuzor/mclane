/**
 * Turning the phone number a buyer typed into the WhatsApp id the agent's
 * channel expects: digits only, country code in front, no plus.
 */

/** City → dialling code, so "0803…" in Lagos becomes 234803… */
const DIAL_CODES: Record<string, string> = {
  lagos: "234",
  abuja: "234",
  "port harcourt": "234",
  "port-harcourt": "234",
  accra: "233",
  nairobi: "254",
  london: "44",
};

export function dialCodeForCity(city: string) {
  return DIAL_CODES[city.trim().toLowerCase()] ?? "234";
}

/** `+234 (0)803 111 2222` → `2348031112222`. Null when there is no usable number. */
export function waIdFromContact(contact: string | undefined | null, dialCode = "234") {
  const digits = (contact ?? "").replace(/\D/g, "");
  if (digits.length < 7) return null;
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.length >= 11 && !digits.startsWith("0")) {
    // Already international: 234…, 233…, 44…
    if (digits.startsWith(dialCode)) return digits;
    return digits;
  }
  const area = digits.replace(/^0+/, "");
  if (!area) return null;
  const withCode = `${dialCode}${area}`;
  return withCode.length >= 9 ? withCode : null;
}

/** What the seller sees: `2348031112222` → `+234 803 111 2222`. */
export function formatWaId(waId: string) {
  const digits = waId.replace(/\D/g, "");
  if (digits.length < 10) return digits;
  const code = digits.slice(0, 3);
  const rest = digits.slice(3).replace(/(\d{3})(\d{3})(\d+)/, "$1 $2 $3");
  return `+${code} ${rest}`;
}
