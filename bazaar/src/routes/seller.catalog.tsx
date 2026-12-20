import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, MessageCircle, Package, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, EmptyState, PageHeading, Stat } from "@/components/seller/ui";
import { cn } from "@/lib/cn";
import { naira } from "@/lib/seller/format";
import { useSeller } from "@/lib/seller/provider";
import { useSellerMutations } from "@/lib/convex/hooks";
import type { SellerItem, SellerShop } from "@/lib/seller/types";

export const Route = createFileRoute("/seller/catalog")({
  head: () => ({
    meta: [{ title: "Catalog · Bazaar Seller" }],
  }),
  component: CatalogPage,
});

const sourceLabel: Record<SellerItem["source"], string> = {
  photo: "from a photo",
  voice: "from a voice note",
  video: "from a video",
  doc: "from a document",
  manual: "typed",
};

const field =
  "h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm outline-none placeholder:text-faint focus:border-brand";

function CatalogPage() {
  const { shops } = useSeller();
  const [shopFilter, setShopFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  const visible = shopFilter === "all" ? shops : shops.filter((shop) => shop.id === shopFilter);

  const items = visible.flatMap((shop) =>
    shop.catalog.map((item) => ({ item, shop })),
  );
  const filtered = query.trim()
    ? items.filter(({ item }) => item.name.toLowerCase().includes(query.trim().toLowerCase()))
    : items;
  const soldOut = items.filter(({ item }) => !item.available).length;
  const average = items.length
    ? Math.round(items.reduce((sum, { item }) => sum + item.price, 0) / items.length)
    : 0;

  return (
    <div className="space-y-5">
      <PageHeading
        title="Catalog"
        subtitle="The price list buyers see on your shop page — the same list the WhatsApp bot writes."
        actions={
          shops.length > 1 ? (
            <div className="flex flex-wrap gap-1.5">
              <FilterChip active={shopFilter === "all"} onClick={() => setShopFilter("all")}>
                All shops
              </FilterChip>
              {shops.map((shop) => (
                <FilterChip
                  key={shop.id}
                  active={shopFilter === shop.id}
                  onClick={() => setShopFilter(shop.id)}
                >
                  {shop.name}
                </FilterChip>
              ))}
            </div>
          ) : null
        }
      />

      {shops.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No shop yet"
          body="Add a shop first, then build its catalog here or by texting your shop's WhatsApp number."
          action={
            <Link
              to="/seller/settings"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-fg px-4 text-sm font-semibold text-bg"
            >
              <Plus className="size-4" /> Add a shop
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            <Stat label="Items" value={items.length} icon={Package} />
            <Stat
              label="Sold out"
              value={soldOut}
              tone={soldOut ? "orange" : "plain"}
              hint={soldOut ? "hidden as available" : "all in stock"}
            />
            <Stat label="Average price" value={naira(average)} hint="across the list" />
          </div>

          <Card
            title="Price list"
            subtitle={`${filtered.length} of ${items.length} items`}
            action={
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Find an item"
                  aria-label="Find an item"
                  className="h-9 w-40 rounded-full border border-line bg-bg pl-9 pr-3 text-sm outline-none placeholder:text-faint focus:border-brand sm:w-52"
                />
              </div>
            }
            bodyClassName="p-0"
          >
            {filtered.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                {items.length === 0
                  ? "Nothing yet. Add your first item below."
                  : `No item matches “${query}”.`}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {visible.map((shop) => {
                  const rows = filtered.filter(({ shop: owner }) => owner.id === shop.id);
                  if (rows.length === 0) return null;
                  return (
                    <li key={shop.id} className="px-3 py-2">
                      {visible.length > 1 ? (
                        <p className="px-1 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-faint">
                          {shop.name}
                        </p>
                      ) : null}
                      <ul className="space-y-1.5">
                        {rows.map(({ item }) => (
                          <ItemRow
                            key={item.id}
                            item={item}
                            shop={shop}

                          />
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <AddItem shops={shops} defaultShop={shopFilter} />
        </>
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-9 rounded-full border px-3 text-xs font-semibold",
        active ? "border-transparent bg-fg text-bg" : "border-line text-muted",
      )}
    >
      {children}
    </button>
  );
}

function ItemRow({ item, shop }: { item: SellerItem; shop: SellerShop }) {
  const { saveItem, setItemAvailability, removeItem } = useSellerMutations();
  const [price, setPrice] = useState(String(item.price));
  const [busy, setBusy] = useState(false);
  const dirty = price !== String(item.price);

  async function save() {
    const value = Number(price.replace(/[^\d.]/g, ""));
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("Enter a price");
      return;
    }
    setBusy(true);
    try {
      await saveItem({
        shopId: shop.id,
        name: item.name,
        price: value,
        unit: item.unit ?? undefined,
      });
      toast.success(`${item.name} is now ${naira(value)}`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle() {
    setBusy(true);
    try {
      await setItemAvailability({
        shopId: shop.id,
        itemId: item.id,
        available: !item.available,
      });
      toast.success(item.available ? `${item.name} marked sold out` : `${item.name} is back`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Remove ${item.name} from ${shop.name}?`)) return;
    setBusy(true);
    try {
      await removeItem({ shopId: shop.id, itemId: item.id });
      toast.success(`${item.name} removed`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-2xl border border-line px-3 py-2.5",
        !item.available && "opacity-60",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm font-semibold", !item.available && "line-through")}>
          {item.name}
          {item.unit ? <span className="font-normal text-muted"> · {item.unit}</span> : null}
        </p>
        <p className="text-[11px] text-muted">
          {item.available ? "available" : "sold out"} · {sourceLabel[item.source]}
        </p>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-xs text-faint">₦</span>
        <input
          className="h-9 w-24 rounded-lg border border-line bg-bg px-2 text-sm tabular-nums outline-none focus:border-brand"
          inputMode="numeric"
          aria-label={`Price for ${item.name}`}
          value={price}
          onChange={(event) => setPrice(event.target.value)}
        />
        {dirty ? (
          <button
            type="button"
            onClick={() => void save()}
            disabled={busy}
            aria-label={`Save price for ${item.name}`}
            className="grid size-9 place-items-center rounded-lg bg-fg text-bg disabled:opacity-60"
          >
            <Check className="size-4" />
          </button>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        className="h-9 rounded-lg border border-line px-2.5 text-xs font-medium text-muted disabled:opacity-60"
      >
        {item.available ? "Sold out" : "Restock"}
      </button>
      <button
        type="button"
        onClick={() => void remove()}
        disabled={busy}
        aria-label={`Remove ${item.name}`}
        className="grid size-9 place-items-center rounded-lg text-red-400 hover:bg-red-500/10 disabled:opacity-60"
      >
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}

function AddItem({ shops, defaultShop }: { shops: SellerShop[]; defaultShop: string }) {
  const { saveItem } = useSellerMutations();
  const initial = shops.find((shop) => shop.id === defaultShop)?.id ?? shops[0]?.id ?? "";
  const [shopId, setShopId] = useState<string>(initial);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("");
  const [saving, setSaving] = useState(false);

  const shop = useMemo(() => shops.find((entry) => entry.id === shopId), [shops, shopId]);

  async function add() {
    if (!shop) return;
    const value = Number(price.replace(/[^\d.]/g, ""));
    if (name.trim().length < 2) {
      toast.error("Give the item a name");
      return;
    }
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("Enter a price");
      return;
    }
    setSaving(true);
    try {
      await saveItem({
        shopId: shop.id,
        name: name.trim(),
        price: value,
        unit: unit || undefined,
      });
      toast.success(`${name.trim()} added at ${naira(value)}`);
      setName("");
      setPrice("");
      setUnit("");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (shops.length === 0) return null;

  return (
    <Card
      title="Add an item"
      subtitle="Type it here, or text your shop's WhatsApp number — both write this list."
    >
      <div className="grid gap-2 sm:grid-cols-[1fr_7rem_6rem_auto]">
        {shops.length > 1 ? (
          <select
            aria-label="Shop for the new item"
            value={shopId}
            onChange={(event) => setShopId(event.target.value)}
            className={cn(field, "sm:col-span-4")}
          >
            {shops.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        ) : null}
        <input
          className={field}
          placeholder="Item, e.g. tomatoes"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-label="New item name"
        />
        <input
          className={field}
          placeholder="Price"
          inputMode="numeric"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          aria-label="New item price"
        />
        <input
          className={field}
          placeholder="Unit"
          value={unit}
          onChange={(event) => setUnit(event.target.value)}
          aria-label="New item unit"
        />
        <button
          type="button"
          onClick={() => void add()}
          disabled={saving}
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-fg px-4 text-sm font-semibold text-bg disabled:opacity-60"
        >
          <Plus className="size-4" /> Add
        </button>
      </div>
      {shop?.channel ? (
        <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-teal">
          <MessageCircle className="size-3.5" />
          {shop.channel.displayName ?? shop.channel.waId} can update this list too
        </p>
      ) : null}
    </Card>
  );
}
