import { useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { categories, kinds, type CategoryId, type CityId, type KindId, type Shop } from "@/data/catalog";
import { useMine } from "@/lib/stores";
import { syncPostShop } from "@/lib/convex";
import { cn } from "@/lib/cn";

const durations = [
  { label: "1 hour", ms: 3600e3 },
  { label: "3 hours", ms: 3 * 3600e3 },
  { label: "Today", ms: 10 * 3600e3 },
  { label: "3 days", ms: 72 * 3600e3 },
];

const field = "h-12 w-full rounded-2xl border border-line bg-surface px-4 text-[15px] outline-none placeholder:text-faint focus:border-brand";

export function PostDeal({ center, city, onClose, onCreated }: { center: { lat: number; lng: number }; city: CityId; onClose: () => void; onCreated: (id: string) => void }) {
  const add = useMine((s) => s.add);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<KindId>("shop");
  const [category, setCategory] = useState<CategoryId>("food");
  const [title, setTitle] = useState("");
  const [pct, setPct] = useState(20);
  const [dur, setDur] = useState(1);
  const [phone, setPhone] = useState("");

  function submit() {
    if (!name.trim() || !title.trim()) {
      toast.error("Add your business name and the deal.");
      return;
    }
    const id = `mine-${Date.now()}`;
    const shop: Shop = {
      id, name: name.trim(), kind, category, city, neighborhood: "Pinned on map", address: `${center.lat.toFixed(4)}, ${center.lng.toFixed(4)}`,
      lat: center.lat, lng: center.lng, rating: 5, reviews: 0, hours: { open: 0, close: 0 },
      blurb: "New on Bazaar.", tags: ["new"], phone: phone.trim() || undefined, mine: true,
      deals: [{ id: "d1", title: title.trim(), pct, endsAt: Date.now() + durations[dur].ms }],
    };
    add(shop);
    syncPostShop(shop);
    toast.success("Live on the map.");
    onCreated(id);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] border border-line bg-bg p-5 shadow-lift sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight">Post a deal</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-10 place-items-center rounded-full border border-line"><X className="size-4" /></button>
        </div>
        <p className="mt-1 text-sm text-muted">Your pin drops at the centre of the map. Move the map first if needed.</p>
        <div className="mt-4 space-y-3">
          <input className={field} placeholder="Business name" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            {kinds.map((k) => (
              <button key={k.id} type="button" onClick={() => setKind(k.id)} className={cn("h-9 rounded-full border px-3.5 text-sm font-medium", kind === k.id ? "border-transparent bg-fg text-bg" : "border-line text-muted")}>
                {k.label.replace(/s$/, "")}
              </button>
            ))}
          </div>
          <select className={field} value={category} onChange={(e) => setCategory(e.target.value as CategoryId)}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <input className={field} placeholder="Deal, e.g. Fresh fish, today only" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted">Discount: {pct}%</p>
            <input type="range" min={5} max={70} step={5} value={pct} onChange={(e) => setPct(+e.target.value)} className="w-full accent-[#7c5cff]" />
          </div>
          <div className="flex flex-wrap gap-2">
            {durations.map((d, i) => (
              <button key={d.label} type="button" onClick={() => setDur(i)} className={cn("h-9 rounded-full border px-3.5 text-sm font-medium", dur === i ? "border-transparent bg-fg text-bg" : "border-line text-muted")}>
                {d.label}
              </button>
            ))}
          </div>
          <input className={field} placeholder="WhatsApp / phone (optional)" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <button type="button" onClick={submit} className="mt-5 h-12 w-full rounded-full bg-fg text-[15px] font-semibold text-bg">Publish to map</button>
      </div>
    </div>
  );
}
