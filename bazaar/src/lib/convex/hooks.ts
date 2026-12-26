import { useMutation, useQuery } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { convexEnabled } from "@/lib/convex";
import { api } from "../../../convex/_generated/api";
import type { Shop } from "@/data/catalog";

/**
 * Live reads. Each hook opens a subscription, so a write from the dashboard, the
 * WhatsApp agent or another tab lands here without a refetch.
 */

/** Every shop the signed-in seller owns, with catalog, deals and requests. */
export function useSellerShops() {
  return useQuery(api.seller.mine);
}

/** Dashboard KPIs, feed and attention list for the signed-in seller. */
export function useSellerOverview() {
  return useQuery(api.sellerInsights.overview);
}

/** Every review on the signed-in seller's shops, published and hidden. */
export function useSellerReviews() {
  return useQuery(api.reviews.forSeller);
}

/** Customers derived from the signed-in seller's requests. */
export function useSellerCustomers() {
  return useQuery(api.sellerInsights.customers);
}

function useConvexShopCatalog(slug: string | undefined) {
  return useQuery(api.catalog.forShop, slug ? { slug } : "skip");
}

/**
 * A shop's live catalog, keyed by slug. Public — buyers see price changes at once.
 * Without a Convex deployment there is no subscription; the page falls back to
 * its seed catalog, so the hook must not call `useQuery` in that mode.
 */
export const useShopCatalog = convexEnabled ? useConvexShopCatalog : () => undefined;

function useConvexShopDeals(slug: string | undefined) {
  return useQuery(api.deals.live, slug ? { slug } : "skip");
}

/** Live deals for a shop, with the item scope and caps the price depends on. */
export const useShopDeals = convexEnabled ? useConvexShopDeals : () => undefined;

/** Writes. Convex re-runs every affected subscription after each one. */
export function useSellerMutations() {
  return {
    createShop: useMutation(api.seller.create),
    updateShop: useMutation(api.seller.update),
    removeShop: useMutation(api.seller.remove),
    attachPhoto: useMutation(api.seller.attachPhoto),
    claimByCode: useMutation(api.seller.claimByCode),
    claimDeviceShops: useMutation(api.seller.claimDeviceShops),
    publishDeal: useMutation(api.seller.publishDeal),
    expireDeal: useMutation(api.seller.expireDeal),
    setRequestStatus: useMutation(api.seller.setRequestStatus),
    quote: useMutation(api.seller.quote),
    replyToRequest: useMutation(api.seller.replyToRequest),
    saveItem: useMutation(api.seller.upsertCatalogItem),
    setItemAvailability: useMutation(api.seller.setCatalogAvailability),
    setItemStock: useMutation(api.seller.setCatalogStock),
    removeItem: useMutation(api.seller.removeCatalogItem),
    attachItemImage: useMutation(api.catalog.attachImage),
    removeItemImage: useMutation(api.catalog.removeImage),
    reorderItems: useMutation(api.catalog.reorder),
    bulkPrice: useMutation(api.catalog.bulkPrice),
    markSeen: useMutation(api.sellerInsights.markSeen),
    setReviewVisibility: useMutation(api.reviews.setVisibility),
    uploadUrl: useMutation(api.files.generateUploadUrl),
  };
}

/** Admin review: shops waiting on a human, plus recent decisions. */
export function useModerationQueue() {
  return useQuery(api.moderation.queue);
}

/** One shop with its catalog, photos and WhatsApp thread, for the reviewer. */
export function useModerationDetail(shopId: string | undefined) {
  return useQuery(
    api.moderation.detail,
    shopId ? { shopId: shopId as never } : "skip",
  );
}

export function useIsAdmin() {
  return useQuery(api.moderation.isAdmin);
}

export function usePendingShopCount() {
  return useQuery(api.moderation.pendingCount);
}

export function useModerationMutations() {
  return {
    decide: useMutation(api.moderation.decide),
  };
}

/** One shop by slug. Owners get their own shop back while it is still in review. */
const shopBySlugRef = makeFunctionReference<
  "query",
  { slug: string },
  (Shop & { status?: string; rejectionReason?: string | null }) | null
>("shops:bySlug");

function useConvexShopBySlug(slug: string | undefined) {
  return useQuery(shopBySlugRef, slug ? { slug } : "skip");
}

export const useShopBySlug = convexEnabled ? useConvexShopBySlug : () => undefined;
