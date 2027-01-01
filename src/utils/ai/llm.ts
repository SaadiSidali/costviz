import type { Workload } from "../../models/model";
import type { StackNode, Rates } from "../../models/model";
import { planOf, profileOf } from "../../config/catalog";
import { unitRates } from "../pricing/billing";

export function aiTaskOf(n: StackNode) {
  return (
    profileOf(n).aiTask ??
    (planOf(n.data.kind, profileOf(n)).rates.imageOutputToken !== undefined
      ? "image"
      : "chat")
  );
}
export function aiPromptTokens(n: StackNode, w: Workload) {
  const c = n.data.config,
    t = aiTaskOf(n);
  return (
    w.inputTokens +
    (t === "document" ? c.aiPages * c.aiPageTokens : 0) +
    (["vision", "image"].includes(t)
      ? c.aiInputImages * c.aiImageInputTokens
      : 0)
  );
}
export function aiBreakdown(
  n: StackNode,
  w: Workload,
  snapshot: Rates,
  factor = 1,
) {
  const c = n.data.config,
    t = aiTaskOf(n),
    plan = planOf(n.data.kind, profileOf(n));
  const tasks = ((w.users * w.llmCalls * c.llmTrafficPercent) / 100) * factor,
    calls = tasks * c.aiSteps;
  const r = unitRates(n, snapshot, aiPromptTokens(n, w));
  const text =
    (w.inputTokens + (t === "document" ? c.aiPages * c.aiPageTokens : 0)) *
    calls;
  const images = ["vision", "image"].includes(t)
    ? c.aiInputImages * c.aiImageInputTokens * calls
    : 0;
  const generated =
    t === "image" ? c.aiOutputImages * c.aiImageOutputTokens * calls : 0;
  const output =
    plan.rates.imageOutputToken !== undefined && plan.rates.outputToken === 0
      ? 0
      : w.outputTokens * calls;
  const rows = [
    {
      action: "Read uncached prompt / document text",
      quantity: (text * (100 - w.cacheReadPercent - w.cacheWritePercent)) / 100,
      unit: "tokens",
      price: (r.inputToken ?? 0) / 1e6,
    },
    {
      action: "Read cached prompt text",
      quantity: (text * w.cacheReadPercent) / 100,
      unit: "tokens",
      price: (r.cacheReadToken ?? r.inputToken ?? 0) / 1e6,
    },
    {
      action: "Write prompt text to cache",
      quantity: (text * w.cacheWritePercent) / 100,
      unit: "tokens",
      price: (r.cacheWriteToken ?? r.inputToken ?? 0) / 1e6,
    },
    {
      action: "Analyze input / reference images",
      quantity: images,
      unit: "image tokens",
      price: (r.imageInputToken ?? r.inputToken ?? 0) / 1e6,
    },
    {
      action: "Generate reply / code / reasoning",
      quantity: output,
      unit: "tokens",
      price: (r.outputToken ?? 0) / 1e6,
    },
    {
      action: "Create output images",
      quantity: generated,
      unit: "image tokens",
      price: (r.imageOutputToken ?? 0) / 1e6,
    },
    {
      action:
        r.aiSearch === undefined
          ? "Search / external tools (editable planning rate)"
          : "Search operations (listed rate)",
      quantity: c.aiSearches * calls,
      unit: "searches",
      price: r.aiSearch ?? c.aiSearchPrice,
    },
    {
      action: "Model request fee",
      quantity: calls,
      unit: "requests",
      price: r.aiRequest ?? 0,
    },
  ].map((row) => ({ ...row, cost: row.quantity * row.price }));
  const subtotal = rows.reduce((s, r) => s + r.cost, 0);
  rows.push({
    action: "Routing / funding overhead (editable assumption)",
    quantity: subtotal,
    unit: "USD subtotal",
    price: c.aiOverheadPercent / 100,
    cost: (subtotal * c.aiOverheadPercent) / 100,
  });
  return {
    tasks,
    calls,
    promptTokens: aiPromptTokens(n, w),
    rows,
    total: subtotal * (1 + c.aiOverheadPercent / 100),
    longContext:
      !!plan.llm?.longContext &&
      aiPromptTokens(n, w) >= plan.llm.longContext.fromInputTokens,
  };
}

export function llmUsage(w: Workload, share = 100, factor = 1) {
  const calls = ((w.users * w.llmCalls * share) / 100) * factor;
  const input = calls * w.inputTokens;
  return {
    calls,
    input,
    uncachedInput:
      (input * (100 - w.cacheReadPercent - w.cacheWritePercent)) / 100,
    cachedInput: (input * w.cacheReadPercent) / 100,
    cacheWriteInput: (input * w.cacheWritePercent) / 100,
    output: calls * w.outputTokens,
  };
}
