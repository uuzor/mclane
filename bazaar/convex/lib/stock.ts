import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

export async function findItem(ctx: MutationCtx, shopId: Id<"shops">, itemName: string) {
  const items = await ctx.db
    .query("catalogItems")
    .withIndex("by_shop", (q) => q.eq("shopId", shopId))
    .collect();
  const wanted = itemName.trim().toLowerCase();
  return items.find((item) => item.name.toLowerCase() === wanted) ?? null;
}

/** The catalog row for a name in this shop, or null when the shop never listed it. */
export const catalogItem = findItem;

/**
 * Move an item's stock by `delta`, never below zero. Items without a tracked
 * stock are left alone, so confirming a booking on an untracked item is free.
 */
export async function adjustStock(
  ctx: MutationCtx,
  shopId: Id<"shops">,
  itemName: string,
  delta: number,
) {
  const match = await findItem(ctx, shopId, itemName);
  if (!match || match.stock === undefined) return null;

  const stock = Math.max(0, match.stock + delta);
  await ctx.db.patch(match._id, { stock, available: stock > 0, updatedAt: Date.now() });
  return stock;
}

/** Null when the shop never listed the item; otherwise whether it can be sold right now. */
export async function isSoldOut(ctx: MutationCtx, shopId: Id<"shops">, itemName: string) {
  const match = await findItem(ctx, shopId, itemName);
  if (!match) return null;
  return !match.available || (match.stock !== undefined && match.stock <= 0);
}
