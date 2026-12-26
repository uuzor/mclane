import { useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ImagePlus,
  MessageCircle,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Card, EmptyState, PageHeading, Stat } from "@/components/seller/ui";
import { cn } from "@/lib/cn";
import { naira, relativeTime } from "@/lib/seller/format";
import { isFresh } from "../../convex/lib/offers";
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

const csvCell = (value: string | number | null) => `"${String(value ?? "").replace(/"/g, '""')}"`;

function CatalogPage() {
  const { shops } = useSeller();
  const [shopFilter, setShopFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);

  const visible = shopFilter === "all" ? shops : shops.filter((shop) => shop.id === shopFilter);
  const rows = visible.flatMap((shop) => shop.catalog.map((item) => ({ item, shop })));
  const categories = [...new Set(rows.map(({ item }) => item.category).filter(Boolean))] as string[];

  const needle = query.trim().toLowerCase();
  const filtered = rows.filter(({ item }) => {
    if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
    if (!needle) return true;
    return [item.name, item.category, item.description].some((value) =>
      value?.toLowerCase().includes(needle),
    );
  });

  const soldOut = rows.filter(({ item }) => !item.available).length;
  const noPhoto = rows.filter(({ item }) => !item.imageUrl).length;
  const average = rows.length
    ? Math.round(rows.reduce((sum, { item }) => sum + item.price, 0) / rows.length)
    : 0;

  const selectedRows = filtered.filter(({ item }) => selected.includes(item.id));

  function toggleSelected(itemId: string) {
    setSelected((current) =>
      current.includes(itemId) ? current.filter((id) => id !== itemId) : [...current, itemId],
    );
  }

  function exportCsv() {
    const header = ["name", "category", "price", "unit", "stock", "available", "shop", "description"];
    const lines = filtered.map(({ item, shop }) =>
      [
        item.name,
        item.category,
        item.price,
        item.unit,
        item.stock,
        item.available ? "yes" : "no",
        shop.name,
        item.description,
      ]
        .map(csvCell)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `bazaar-catalog-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} item${filtered.length === 1 ? "" : "s"}`);
  }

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
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Stat label="Items" value={rows.length} icon={Package} />
            <Stat
              label="Sold out"
              value={soldOut}
              tone={soldOut ? "orange" : "plain"}
              hint={soldOut ? "hidden as available" : "all in stock"}
            />
            <Stat
              label="No photo"
              value={noPhoto}
              tone={noPhoto ? "teal" : "plain"}
              hint={noPhoto ? "a photo sells faster" : "every item has one"}
            />
            <Stat label="Average price" value={naira(average)} hint="across the list" />
          </div>

          <Card
            title="Price list"
            subtitle={`${filtered.length} of ${rows.length} items`}
            action={
              <div className="flex flex-wrap items-center gap-2">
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
                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold text-muted hover:text-fg"
                >
                  <Download className="size-3.5" /> CSV
                </button>
              </div>
            }
            bodyClassName="p-0"
          >
            {categories.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 border-b border-line px-3 py-2.5">
                <FilterChip active={categoryFilter === "all"} onClick={() => setCategoryFilter("all")}>
                  Every category
                </FilterChip>
                {categories.map((category) => (
                  <FilterChip
                    key={category}
                    active={categoryFilter === category}
                    onClick={() => setCategoryFilter(category)}
                  >
                    {category}
                  </FilterChip>
                ))}
              </div>
            ) : null}

            {selectedRows.length > 0 ? (
              <BulkBar
                count={selectedRows.length}
                itemIds={selectedRows.map(({ item }) => item.id)}
                shopId={selectedRows[0].shop.id}
                onDone={() => setSelected([])}
              />
            ) : null}

            {filtered.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                {rows.length === 0
                  ? "Nothing yet. Add your first item below."
                  : `No item matches “${query || categoryFilter}”.`}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {visible.map((shop) => {
                  const shopRows = filtered.filter(({ shop: owner }) => owner.id === shop.id);
                  if (shopRows.length === 0) return null;
                  return (
                    <li key={shop.id} className="px-3 py-2">
                      {visible.length > 1 ? (
                        <p className="px-1 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-faint">
                          {shop.name}
                        </p>
                      ) : null}
                      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {shopRows.map(({ item }, index) => (
                          <ItemCard
                            key={item.id}
                            item={item}
                            shop={shop}
                            selected={selected.includes(item.id)}
                            onSelect={() => toggleSelected(item.id)}
                            siblings={shopRows.map(({ item: entry }) => entry.id)}
                            index={index}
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
        "h-8 rounded-full border px-3 text-xs font-semibold",
        active ? "border-transparent bg-fg text-bg" : "border-line text-muted",
      )}
    >
      {children}
    </button>
  );
}

function BulkBar({
  count,
  itemIds,
  shopId,
  onDone,
}: {
  count: number;
  itemIds: string[];
  shopId: string;
  onDone: () => void;
}) {
  const { bulkPrice } = useSellerMutations();
  const [mode, setMode] = useState<"percent" | "set">("percent");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  async function apply() {
    const parsed = Number(value.replace(/[^\d.-]/g, ""));
    if (!Number.isFinite(parsed)) {
      toast.error(mode === "percent" ? "Enter a percentage" : "Enter a price");
      return;
    }
    setBusy(true);
    try {
      const changed = await bulkPrice({
        shopId: shopId as never,
        itemIds: itemIds as never,
        mode,
        value: parsed,
      });
      toast.success(
        changed
          ? `${changed} price${changed === 1 ? "" : "s"} updated`
          : "Nothing to change — those prices already match",
      );
      setValue("");
      onDone();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2 px-3 py-2.5">
      <span className="text-xs font-semibold">{count} selected</span>
      <div className="flex overflow-hidden rounded-full border border-line">
        {(["percent", "set"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setMode(option)}
            className={cn(
              "h-8 px-3 text-xs font-semibold",
              mode === option ? "bg-fg text-bg" : "text-muted",
            )}
          >
            {option === "percent" ? "% change" : "Set price"}
          </button>
        ))}
      </div>
      <input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        inputMode="numeric"
        aria-label={mode === "percent" ? "Percentage change" : "New price"}
        placeholder={mode === "percent" ? "e.g. -10" : "e.g. 2500"}
        className="h-8 w-24 rounded-lg border border-line bg-bg px-2 text-sm tabular-nums outline-none focus:border-brand"
      />
      <button
        type="button"
        onClick={() => void apply()}
        disabled={busy}
        className="h-8 rounded-full bg-fg px-3 text-xs font-semibold text-bg disabled:opacity-60"
      >
        Apply
      </button>
      <button
        type="button"
        onClick={onDone}
        className="inline-flex h-8 items-center gap-1 rounded-full px-2 text-xs text-muted hover:text-fg"
      >
        <X className="size-3.5" /> Clear
      </button>
    </div>
  );
}

function ItemCard({
  item,
  shop,
  selected,
  onSelect,
  siblings,
  index,
}: {
  item: SellerItem;
  shop: SellerShop;
  selected: boolean;
  onSelect: () => void;
  siblings: string[];
  index: number;
}) {
  const {
    saveItem,
    setItemAvailability,
    setItemStock,
    confirmPrice,
    removeItem,
    attachItemImage,
    removeItemImage,
    reorderItems,
    uploadUrl,
  } = useSellerMutations();
  const fileInput = useRef<HTMLInputElement>(null);
  const [price, setPrice] = useState(String(item.price));
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [category, setCategory] = useState(item.category ?? "");
  const [description, setDescription] = useState(item.description ?? "");
  const dirty = price !== String(item.price);

  async function run(task: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await task();
      toast.success(success);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function savePrice() {
    const value = Number(price.replace(/[^\d.]/g, ""));
    if (!Number.isFinite(value) || value < 0) {
      toast.error("Enter a price");
      return;
    }
    void run(
      () =>
        saveItem({
          shopId: shop.id as never,
          name: item.name,
          price: value,
          unit: item.unit ?? undefined,
        }),
      `${item.name} is now ${naira(value)}`,
    );
  }

  function saveDetails() {
    void run(
      () =>
        saveItem({
          shopId: shop.id as never,
          name: item.name,
          price: item.price,
          unit: item.unit ?? undefined,
          category: category || undefined,
          description: description || undefined,
        }),
      `${item.name} details saved`,
    );
  }

  function stepStock(delta: number) {
    const next = Math.max(0, (item.stock ?? 0) + delta);
    void run(
      () => setItemStock({ shopId: shop.id as never, itemId: item.id as never, stock: next }),
      next === 0 ? `${item.name} is sold out` : `${item.name}: ${next} left`,
    );
  }

  function upload(file: File) {
    void run(async () => {
      const target = await uploadUrl({});
      const response = await fetch(target, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!response.ok) throw new Error("Upload failed");
      const { storageId } = (await response.json()) as { storageId: string };
      await attachItemImage({ itemId: item.id as never, imageId: storageId as never });
    }, `Photo added to ${item.name}`);
  }

  function move(direction: -1 | 1) {
    const order = [...siblings];
    const from = order.indexOf(item.id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    void run(() => reorderItems({ itemIds: order as never }), "Order saved");
  }

  return (
    <li
      className={cn(
        "space-y-2 rounded-2xl border p-2.5",
        selected ? "border-brand/60 bg-brand/5" : "border-line",
        !item.available && "opacity-70",
      )}
    >
      <div className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={selected}
          onChange={onSelect}
          aria-label={`Select ${item.name}`}
          className="mt-1 size-4 shrink-0 accent-[var(--brand)]"
        />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={busy}
          aria-label={item.imageUrl ? `Replace photo for ${item.name}` : `Add a photo for ${item.name}`}
          className="group relative size-14 shrink-0 overflow-hidden rounded-xl border border-line bg-surface-2"
        >
          {item.imageUrl ? (
            <img src={item.imageUrl} alt="" className="size-full object-cover" />
          ) : (
            <span className="grid size-full place-items-center text-faint">
              <ImagePlus className="size-5" />
            </span>
          )}
          <span className="absolute inset-x-0 bottom-0 hidden bg-bg/80 py-0.5 text-[9px] font-semibold text-muted group-hover:block">
            {item.imageUrl ? "Replace" : "Add"}
          </span>
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label={`Photo file for ${item.name}`}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) upload(file);
            event.target.value = "";
          }}
        />
        <div className="min-w-0 flex-1">
          <p className={cn("truncate text-sm font-semibold", !item.available && "line-through")}>
            {item.name}
          </p>
          <p className="text-[11px] leading-snug text-muted">
            {item.category ? `${item.category} · ` : ""}
            {item.available ? "available" : "sold out"} · {sourceLabel[item.source]}
          </p>
          <PriceCheck
            item={item}
            onConfirm={() =>
              void run(
                () => confirmPrice({ shopId: shop.id as never, itemId: item.id as never }),
                `${item.name}: price confirmed`,
              )
            }
          />
          <button
            type="button"
            onClick={() => setEditing((open) => !open)}
            className="text-[11px] font-semibold text-brand"
          >
            {editing ? "Hide details" : "Edit details"}
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!window.confirm(`Remove ${item.name} from ${shop.name}?`)) return;
            void run(
              () => removeItem({ shopId: shop.id as never, itemId: item.id as never }),
              `${item.name} removed`,
            );
          }}
          disabled={busy}
          aria-label={`Remove ${item.name}`}
          className="grid size-8 place-items-center rounded-lg text-red-400 hover:bg-red-500/10 disabled:opacity-60"
        >
          <Trash2 className="size-4" />
        </button>
      </div>

      {editing ? (
        <div className="grid gap-1.5">
          <input
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="Category, e.g. Fabrics"
            aria-label={`Category for ${item.name}`}
            className="h-9 w-full rounded-lg border border-line bg-bg px-2 text-sm outline-none placeholder:text-faint focus:border-brand"
          />
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="One line buyers see under the name"
            aria-label={`Description for ${item.name}`}
            className="h-9 w-full rounded-lg border border-line bg-bg px-2 text-sm outline-none placeholder:text-faint focus:border-brand"
          />
          <button
            type="button"
            onClick={saveDetails}
            disabled={busy}
            className="h-9 rounded-lg bg-fg text-xs font-semibold text-bg disabled:opacity-60"
          >
            Save details
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-1 rounded-lg border border-line px-1.5">
          <span className="text-[11px] text-faint">₦</span>
          <input
            className="h-8 w-20 bg-transparent text-sm tabular-nums outline-none"
            inputMode="numeric"
            aria-label={`Price for ${item.name}`}
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
          {dirty ? (
            <button
              type="button"
              onClick={savePrice}
              disabled={busy}
              aria-label={`Save price for ${item.name}`}
              className="grid size-7 place-items-center rounded-md bg-fg text-bg disabled:opacity-60"
            >
              <Check className="size-3.5" />
            </button>
          ) : null}
        </div>

        {item.stock === null ? (
          <button
            type="button"
            onClick={() =>
              void run(
                () => setItemStock({ shopId: shop.id as never, itemId: item.id as never, stock: 10 }),
                `Tracking stock for ${item.name} — starting at 10`,
              )
            }
            disabled={busy}
            className="h-8 rounded-lg border border-line px-2 text-[11px] font-medium text-muted disabled:opacity-60"
          >
            Track stock
          </button>
        ) : (
          <div className="flex items-center rounded-lg border border-line">
            <button
              type="button"
              onClick={() => stepStock(-1)}
              disabled={busy || item.stock <= 0}
              aria-label={`One fewer ${item.name}`}
              className="grid size-7 place-items-center text-muted disabled:opacity-40"
            >
              −
            </button>
            <span className="min-w-6 text-center text-xs font-semibold tabular-nums">{item.stock}</span>
            <button
              type="button"
              onClick={() => stepStock(1)}
              disabled={busy}
              aria-label={`One more ${item.name}`}
              className="grid size-7 place-items-center text-muted disabled:opacity-40"
            >
              +
            </button>
            <button
              type="button"
              onClick={() =>
                void run(
                  () => setItemStock({ shopId: shop.id as never, itemId: item.id as never, stock: null }),
                  `${item.name} no longer tracks stock`,
                )
              }
              disabled={busy}
              aria-label={`Stop tracking stock for ${item.name}`}
              className="grid size-7 place-items-center text-faint hover:text-fg"
            >
              <X className="size-3" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() =>
            void run(
              () =>
                setItemAvailability({
                  shopId: shop.id as never,
                  itemId: item.id as never,
                  available: !item.available,
                }),
              item.available ? `${item.name} marked sold out` : `${item.name} is back`,
            )
          }
          disabled={busy}
          className="h-8 rounded-lg border border-line px-2 text-[11px] font-medium text-muted disabled:opacity-60"
        >
          {item.available ? "Sold out" : "Restock"}
        </button>

        {item.imageUrl ? (
          <button
            type="button"
            onClick={() =>
              void run(
                () => removeItemImage({ itemId: item.id as never }),
                `Photo removed from ${item.name}`,
              )
            }
            disabled={busy}
            aria-label={`Remove photo for ${item.name}`}
            className="h-8 rounded-lg px-1.5 text-[11px] text-faint hover:text-fg disabled:opacity-60"
          >
            No photo
          </button>
        ) : null}

        <div className="ml-auto flex items-center">
          <button
            type="button"
            onClick={() => move(-1)}
            disabled={busy || index === 0}
            aria-label={`Move ${item.name} up`}
            className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 disabled:opacity-30"
          >
            <ChevronUp className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => move(1)}
            disabled={busy || index === siblings.length - 1}
            aria-label={`Move ${item.name} down`}
            className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 disabled:opacity-30"
          >
            <ChevronDown className="size-4" />
          </button>
        </div>
      </div>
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
  const [category, setCategory] = useState("");
  const [stock, setStock] = useState("");
  const [saving, setSaving] = useState(false);

  const shop = useMemo(() => shops.find((entry) => entry.id === shopId), [shops, shopId]);
  const knownCategories = useMemo(
    () => [...new Set((shop?.catalog ?? []).map((item) => item.category).filter(Boolean))] as string[],
    [shop],
  );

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
        shopId: shop.id as never,
        name: name.trim(),
        price: value,
        unit: unit || undefined,
        category: category || undefined,
        stock: stock.trim() === "" ? undefined : Number(stock.replace(/[^\d]/g, "")),
      });
      toast.success(`${name.trim()} added at ${naira(value)}`);
      setName("");
      setPrice("");
      setUnit("");
      setStock("");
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
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_0.7fr_0.9fr_0.7fr_auto]">
        {shops.length > 1 ? (
          <select
            aria-label="Shop for the new item"
            value={shopId}
            onChange={(event) => setShopId(event.target.value)}
            className={cn(field, "lg:col-span-6")}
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
        <input
          className={field}
          placeholder="Category"
          list="bazaar-categories"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          aria-label="New item category"
        />
        <datalist id="bazaar-categories">
          {knownCategories.map((entry) => (
            <option key={entry} value={entry} />
          ))}
        </datalist>
        <input
          className={field}
          placeholder="Stock"
          inputMode="numeric"
          value={stock}
          onChange={(event) => setStock(event.target.value)}
          aria-label="New item stock"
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
      <p className="mt-2 text-[11px] text-faint">
        Leave stock empty to sell without a count — the item never runs out.
      </p>
      {shop?.channel ? (
        <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-teal">
          <MessageCircle className="size-3.5" />
          {shop.channel.displayName ?? shop.channel.waId} can update this list too
        </p>
      ) : null}
    </Card>
  );
}

/** Only stale prices nag: one tap says the number still holds, and the feed trusts it again. */
function PriceCheck({ item, onConfirm }: { item: SellerItem; onConfirm: () => void }) {
  const confirmedAt = item.priceConfirmedAt ?? item.updatedAt;
  if (isFresh(confirmedAt, Date.now())) return null;
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className="text-orange">
        {item.priceConfirmedAt
          ? `price checked ${relativeTime(item.priceConfirmedAt)}`
          : `last edited ${relativeTime(item.updatedAt)}`}
      </span>
      <button
        type="button"
        onClick={onConfirm}
        className="rounded-full border border-line px-2 py-0.5 font-semibold text-muted"
      >
        Still {naira(item.price)}?
      </button>
    </p>
  );
}
