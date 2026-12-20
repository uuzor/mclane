import type { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";

/**
 * Types come from the Convex functions themselves, so a change to what the
 * backend returns breaks the UI at compile time instead of at runtime.
 */
type SellerShops = FunctionReturnType<typeof api.seller.mine>;

export type SellerShop = SellerShops[number];
export type SellerItem = SellerShop["catalog"][number];
export type SellerDeal = SellerShop["deals"][number];
export type SellerRequest = SellerShop["requests"][number];

export type SellerOverview = FunctionReturnType<typeof api.sellerInsights.overview>;
export type SellerFeedEvent = SellerOverview["feed"][number];
export type SellerReview = FunctionReturnType<typeof api.reviews.forSeller>[number];
export type SellerCustomer = FunctionReturnType<typeof api.sellerInsights.customers>[number];
