import { toast } from "sonner";

/**
 * Sends a deal page to the native share sheet where the browser has one, and to the clipboard
 * everywhere else: the deal page is built for a WhatsApp status, not for a link eaten by an app.
 */
export const dealUrl = (id: string) => `${window.location.origin}/deals/${id}`;

export async function shareDeal(deal: { id: string; title: string }) {
  const url = dealUrl(deal.id);
  if (navigator.share) {
    try {
      await navigator.share({ title: deal.title, url });
      return;
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Link copied — paste it into your WhatsApp status");
  } catch {
    toast.error("Could not copy the link", { description: url });
  }
}
