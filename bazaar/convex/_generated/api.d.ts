/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as agent from "../agent.js";
import type * as bookings from "../bookings.js";
import type * as catalog from "../catalog.js";
import type * as crons from "../crons.js";
import type * as deals from "../deals.js";
import type * as demo from "../demo.js";
import type * as events from "../events.js";
import type * as files from "../files.js";
import type * as http from "../http.js";
import type * as lib_moderation from "../lib/moderation.js";
import type * as lib_offers from "../lib/offers.js";
import type * as lib_outbound from "../lib/outbound.js";
import type * as lib_phone from "../lib/phone.js";
import type * as lib_pricing from "../lib/pricing.js";
import type * as lib_stock from "../lib/stock.js";
import type * as moderation from "../moderation.js";
import type * as reviews from "../reviews.js";
import type * as saves from "../saves.js";
import type * as seller from "../seller.js";
import type * as sellerInsights from "../sellerInsights.js";
import type * as shops from "../shops.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  agent: typeof agent;
  bookings: typeof bookings;
  catalog: typeof catalog;
  crons: typeof crons;
  deals: typeof deals;
  demo: typeof demo;
  events: typeof events;
  files: typeof files;
  http: typeof http;
  "lib/moderation": typeof lib_moderation;
  "lib/offers": typeof lib_offers;
  "lib/outbound": typeof lib_outbound;
  "lib/phone": typeof lib_phone;
  "lib/pricing": typeof lib_pricing;
  "lib/stock": typeof lib_stock;
  moderation: typeof moderation;
  reviews: typeof reviews;
  saves: typeof saves;
  seller: typeof seller;
  sellerInsights: typeof sellerInsights;
  shops: typeof shops;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
