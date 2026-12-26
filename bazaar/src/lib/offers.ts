import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";

/** The shapes the offers feed and the deal page read straight off Convex. */
export type FeedOffer = FunctionReturnType<typeof api.deals.feed>[number];
export type DealPage = NonNullable<FunctionReturnType<typeof api.deals.byId>>;
