import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Copy,
  ExternalLink,
  ImagePlus,
  MessageCircle,
  Plus,
  Store,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Card, EmptyState, PageHeading, Pill } from "@/components/seller/ui";
import {
  categories,
  cities,
  kinds,
  type CategoryId,
  type CityId,
  type KindId,
} from "@/data/catalog";
import { cn } from "@/lib/cn";
import { shortDate } from "@/lib/seller/format";
import { useSeller } from "@/lib/seller/provider";
import { useSellerMutations } from "@/lib/convex/hooks";
import type { SellerShop } from "@/lib/seller/types";

export const Route = createFileRoute("/seller/settings")({
  head: () => ({
    meta: [{ title: "Settings · Bazaar Seller" }],
  }),
  component: SettingsPage,
});

const field =
  "h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm outline-none placeholder:text-faint focus:border-brand";

function SettingsPage() {
  const { shops } = useSeller();
  const [adding, setAdding] = useState(false);

  return (
    <div className="space-y-5">
      <PageHeading
        title="Settings"
        subtitle="Shop details, photos, trading hours and the WhatsApp link."
        actions={
          <button
            type="button"
            onClick={() => setAdding((open) => !open)}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-fg px-4 text-sm font-semibold text-bg"
          >
            <Plus className="size-4" /> {adding ? "Close" : "Add a shop"}
          </button>
        }
      />

      <ClaimBox compact={shops.length > 0} />

      {adding ? (
        <NewShopForm onDone={() => setAdding(false)} />
      ) : null}

      {shops.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No shops yet"
          body="Add your first shop, or link one you registered on WhatsApp with the code the bot sent you."
        />
      ) : (
        <div className="space-y-4">
          {shops.map((shop) => (
            <ShopCard key={shop.id} shop={shop} />
          ))}
        </div>
      )}
    </div>
  );
}

function ClaimBox({ compact }: { compact: boolean }) {
  const { claimByCode } = useSellerMutations();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(!compact);

  async function claim() {
    if (code.trim().length < 4) {
      toast.error("Enter the code the bot sent you");
      return;
    }
    setBusy(true);
    try {
      const shop = await claimByCode({ code });
      toast.success(`Linked ${shop.name}`);
      setCode("");
      setOpen(false);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-left text-sm font-medium text-muted underline underline-offset-4 hover:text-fg"
      >
        Registered another shop on WhatsApp? Link it with a code
      </button>
    );
  }

  return (
    <Card title="Registered on WhatsApp?" subtitle="Enter the code the bot sent you.">
      <div className="flex gap-2">
        <input
          className={cn(field, "uppercase tracking-[0.2em]")}
          placeholder="ABC123"
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          aria-label="WhatsApp claim code"
        />
        <button
          type="button"
          onClick={() => void claim()}
          disabled={busy}
          className="h-11 shrink-0 rounded-xl border border-line px-4 text-sm font-semibold disabled:opacity-60"
        >
          {busy ? "Linking…" : "Link with code"}
        </button>
      </div>
    </Card>
  );
}

function ShopCard({ shop }: { shop: SellerShop }) {
  const { updateShop, attachPhoto, removeShop, uploadUrl } = useSellerMutations();
  const [name, setName] = useState(shop.name);
  const [neighborhood, setNeighborhood] = useState(shop.neighborhood);
  const [address, setAddress] = useState(shop.address);
  const [blurb, setBlurb] = useState(shop.blurb);
  const [phone, setPhone] = useState(shop.phone);
  const [open, setOpen] = useState(shop.open);
  const [close, setClose] = useState(shop.close);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await updateShop({
        shopId: shop.id,
        name,
        neighborhood,
        address,
        blurb,
        phone,
        open,
        close,
      });
      toast.success("Shop details saved");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function upload(file: File) {
    setUploading(true);
    try {
      const target = await uploadUrl({});
      const response = await fetch(target, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!response.ok) throw new Error("Upload failed");
      const { storageId } = (await response.json()) as { storageId: string };
      await attachPhoto({ shopId: shop.id, photoId: storageId as never });
      toast.success("Photo updated");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setUploading(false);
    }
  }

  function copyLink() {
    const url = `${window.location.origin}/shop/${shop.slug}`;
    void navigator.clipboard
      .writeText(url)
      .then(() => toast.success("Shop link copied"))
      .catch(() => toast.error("Could not copy — select the link instead"));
  }

  async function closeShop() {
    if (!window.confirm(`Close ${shop.name}? Its deals, requests and catalog go too.`)) return;
    try {
      await removeShop({ shopId: shop.id });
      toast.success("Shop closed");
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          {shop.name}
          {shop.source === "whatsapp" ? <Pill tone="teal">WhatsApp</Pill> : null}
        </span>
      }
      subtitle={`On Bazaar since ${shortDate(shop.createdAt)} · /shop/${shop.slug}`}
      action={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={copyLink}
            aria-label="Copy shop link"
            className="grid size-9 place-items-center rounded-full border border-line text-muted"
          >
            <Copy className="size-4" />
          </button>
          <Link
            to="/shop/$id"
            params={{ id: shop.slug }}
            aria-label="Open shop page"
            className="grid size-9 place-items-center rounded-full border border-line text-muted"
          >
            <ExternalLink className="size-4" />
          </Link>
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        {shop.photoUrl ? (
          <img src={shop.photoUrl} alt="" className="size-16 rounded-2xl border border-line object-cover" />
        ) : (
          <span className="grid size-16 place-items-center rounded-2xl border border-dashed border-line text-faint">
            <ImagePlus className="size-5" />
          </span>
        )}
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-line px-4 text-sm font-medium text-muted">
          <ImagePlus className="size-4" />
          {uploading ? "Uploading…" : shop.photoUrl ? "Replace photo" : "Upload photo"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={uploading}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
              event.target.value = "";
            }}
          />
        </label>
        {shop.channel ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal/40 px-3 py-1.5 text-xs text-teal">
            <MessageCircle className="size-3.5" />
            WhatsApp {shop.channel.displayName ?? shop.channel.waId}
          </span>
        ) : null}
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <input
          className={cn(field, "sm:col-span-2")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-label="Shop name"
        />
        <input
          className={field}
          placeholder="Neighbourhood"
          value={neighborhood}
          onChange={(event) => setNeighborhood(event.target.value)}
          aria-label="Neighbourhood"
        />
        <input
          className={field}
          placeholder="Street address"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          aria-label="Street address"
        />
        <input
          className={cn(field, "sm:col-span-2")}
          placeholder="What do you sell?"
          value={blurb}
          onChange={(event) => setBlurb(event.target.value)}
          aria-label="What you sell"
        />
        <input
          className={field}
          placeholder="WhatsApp / phone"
          inputMode="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          aria-label="Phone"
        />
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            max={23}
            className={field}
            value={open}
            onChange={(event) => setOpen(+event.target.value)}
            aria-label="Opens at"
          />
          <span className="text-sm text-muted">to</span>
          <input
            type="number"
            min={1}
            max={24}
            className={field}
            value={close}
            onChange={(event) => setClose(+event.target.value)}
            aria-label="Closes at"
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="h-10 rounded-full bg-fg px-5 text-sm font-semibold text-bg disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save details"}
        </button>
        <button
          type="button"
          onClick={() => void closeShop()}
          className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-red-400 hover:bg-red-500/10"
        >
          <Trash2 className="size-4" /> Close shop
        </button>
      </div>
    </Card>
  );
}

function NewShopForm({ onDone }: { onDone: () => void }) {
  const { createShop } = useSellerMutations();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<KindId>("shop");
  const [category, setCategory] = useState<CategoryId>("food");
  const [city, setCity] = useState<CityId>("lagos");
  const [neighborhood, setNeighborhood] = useState("");
  const [address, setAddress] = useState("");
  const [blurb, setBlurb] = useState("");
  const [phone, setPhone] = useState("");
  const [open, setOpen] = useState(9);
  const [close, setClose] = useState(19);
  const [saving, setSaving] = useState(false);

  async function create() {
    setSaving(true);
    const center = cities.find((entry) => entry.id === city);
    // Nudge off the exact centre so shops in the same city do not stack.
    const jitter = () => (Math.random() - 0.5) * 0.02;
    try {
      await createShop({
        name,
        kind,
        category,
        city,
        neighborhood,
        address,
        blurb,
        phone: phone || undefined,
        lat: (center?.lat ?? 6.5) + jitter(),
        lng: (center?.lng ?? 3.38) + jitter(),
        open,
        close,
      });
      toast.success("Shop added");
      onDone();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="New shop" subtitle="It appears on the map as soon as you publish a deal.">
      <div className="grid gap-2 sm:grid-cols-2">
        <input
          className={cn(field, "sm:col-span-2")}
          placeholder="Shop name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-label="New shop name"
        />
        <select
          className={field}
          value={kind}
          onChange={(event) => setKind(event.target.value as KindId)}
          aria-label="Kind"
        >
          {kinds.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </select>
        <select
          className={field}
          value={category}
          onChange={(event) => setCategory(event.target.value as CategoryId)}
          aria-label="Category"
        >
          {categories.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </select>
        <select
          className={field}
          value={city}
          onChange={(event) => setCity(event.target.value as CityId)}
          aria-label="City"
        >
          {cities.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
        </select>
        <input
          className={field}
          placeholder="Neighbourhood"
          value={neighborhood}
          onChange={(event) => setNeighborhood(event.target.value)}
          aria-label="New shop neighbourhood"
        />
        <input
          className={cn(field, "sm:col-span-2")}
          placeholder="Street address"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          aria-label="New shop address"
        />
        <input
          className={cn(field, "sm:col-span-2")}
          placeholder="What do you sell?"
          value={blurb}
          onChange={(event) => setBlurb(event.target.value)}
          aria-label="New shop blurb"
        />
        <input
          className={field}
          placeholder="WhatsApp / phone"
          inputMode="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          aria-label="New shop phone"
        />
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            max={23}
            className={field}
            value={open}
            onChange={(event) => setOpen(+event.target.value)}
            aria-label="New shop opens at"
          />
          <span className="text-sm text-muted">to</span>
          <input
            type="number"
            min={1}
            max={24}
            className={field}
            value={close}
            onChange={(event) => setClose(+event.target.value)}
            aria-label="New shop closes at"
          />
        </div>
      </div>
      <button
        type="button"
        onClick={() => void create()}
        disabled={saving}
        className="mt-3 h-11 w-full rounded-full bg-fg text-sm font-semibold text-bg disabled:opacity-60 sm:w-auto sm:px-6"
      >
        {saving ? "Adding…" : "Add shop"}
      </button>
    </Card>
  );
}
