/** Mastra instance: the seller agent plus the turn workflow. */

import { Mastra } from "@mastra/core/mastra";
import { Agent } from "@mastra/core/agent";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { modelId } from "./llm.js";
import { sellerTurn } from "./workflow.js";

const tokenrouter = createOpenAICompatible({
  name: "tokenrouter",
  baseURL: process.env.TOKENROUTER_BASE_URL ?? "https://api.tokenrouter.com/v1",
  apiKey: process.env.TOKENROUTER_API_KEY ?? "",
});

export const sellerAgent = new Agent({
  name: "bazaar-seller",
  instructions: `You are the Bazaar shop assistant on WhatsApp. You help small shop owners
register their shop and keep their catalog current. You are brief, warm and concrete: one
question at a time, no jargon, prices in the seller's own currency. You never invent prices or
products, and you always confirm a change before publishing it.`,
  model: tokenrouter(modelId),
});

export const mastra = new Mastra({
  agents: { sellerAgent },
  workflows: { sellerTurn },
});
