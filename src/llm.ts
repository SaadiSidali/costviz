import type { Workload } from "./model";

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
