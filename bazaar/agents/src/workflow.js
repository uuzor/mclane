/** Mastra workflow: one inbound WhatsApp message → one or more replies. */

import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { loadTurn, decide, applyTurn } from "./turn.js";

const turnInput = z.object({
  waId: z.string(),
  text: z.string().optional(),
  type: z.string().optional(),
  mediaUrl: z.string().optional(),
  mediaBase64: z.string().optional(),
  mediaId: z.string().optional(),
  mime: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  displayName: z.string().optional(),
  phone: z.string().optional(),
});

const loaded = z.object({ input: turnInput, ctx: z.any() });
const planned = z.object({ input: turnInput, ctx: z.any(), plan: z.any() });
const turnOutput = z.object({
  replies: z.array(z.string()),
  step: z.string(),
  status: z.string(),
  shopId: z.string().nullable(),
  shopSlug: z.string().nullable(),
  transcript: z.string().nullable(),
});

const loadStep = createStep({
  id: "load-context",
  inputSchema: turnInput,
  outputSchema: loaded,
  execute: async ({ inputData }) => loadTurn(inputData),
});

const decideStep = createStep({
  id: "decide",
  inputSchema: loaded,
  outputSchema: planned,
  execute: async ({ inputData }) => ({
    ...inputData,
    plan: await decide({ input: inputData.input, ctx: inputData.ctx }),
  }),
});

const applyStep = createStep({
  id: "apply-and-reply",
  inputSchema: planned,
  outputSchema: turnOutput,
  execute: async ({ inputData }) =>
    applyTurn({ input: inputData.input, ctx: inputData.ctx, plan: inputData.plan }),
});

export const sellerTurn = createWorkflow({
  id: "seller-turn",
  inputSchema: turnInput,
  outputSchema: turnOutput,
})
  .then(loadStep)
  .then(decideStep)
  .then(applyStep)
  .commit();

export async function runTurn(input) {
  const run = await sellerTurn.createRun();
  const result = await run.start({ inputData: input });
  if (result.status !== "success") {
    const detail = JSON.stringify(result).slice(0, 300);
    throw new Error(`seller-turn failed: ${result.status} ${detail}`);
  }
  return result.result;
}
