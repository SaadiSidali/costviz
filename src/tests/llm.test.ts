import { expect, it } from "vitest";
import {
  makeLLMProject,
  makeProject,
  estimate,
  compareStacks,
  parseProject,
  parseComparisons,
  parseRates,
} from "../models/model";
import { unitRates } from "../utils/pricing/billing";
import { planHighlights } from "../components/services/service-choices";
import { services } from "../config/catalog";
import { llmUsage } from "../utils/ai/llm";
import snapshot from "../../public/pricing.json";
import models from "../../public/llm-pricing.json";
const rates = parseRates(snapshot);
it("calculates separate input/output and cache-write charges without double counting input", () => {
  const p = makeLLMProject("openai");
  p.nodes[1].data.profile!.rates = { inputToken: 2, outputToken: 10, cacheReadToken: 0.1, cacheWriteToken: 2.5 };
  p.workload.users = 1000;
  expect(estimate(p, rates).items[0].ai).toBe(90);
  p.workload.cacheReadPercent = 50;
  p.workload.cacheWritePercent = 10;
  expect(estimate(p, rates).total).toBeCloseTo(72);
  const u = llmUsage(p.workload);
  expect(u.uncachedInput + u.cachedInput + u.cacheWriteInput).toBe(u.input);
  p.nodes[1].data.config.llmTrafficPercent = 25;
  expect(estimate(p, rates).total).toBeCloseTo(18);
  expect(estimate(p, rates, 1.2).total).toBeCloseTo(21.6);
  p.workload.users = 0;
  expect(estimate(p, rates).total).toBe(0);
});
it("uses inclusive provider-specific long-context boundaries and retains overrides", () => {
  const o = makeLLMProject("openai").nodes[1],
    g = makeLLMProject("grok").nodes[1],
    h = makeLLMProject("anthropic", "claude-haiku-5-5").nodes[1];
  expect(unitRates(o, rates, 272000).outputToken).toBe(models.models.find(m => m.id === "gpt-6.2-sol")!.rates.outputToken);
  expect(unitRates(o, rates, 272001).outputToken).toBe(models.models.find(m => m.id === "gpt-6.2-sol")!.longContext!.rates.outputToken);
  expect(unitRates(g, rates, 199999).inputToken).toBe(models.models.find(m => m.id === "grok-4.7")!.rates.inputToken);
  expect(unitRates(g, rates, 200000).inputToken).toBe(models.models.find(m => m.id === "grok-4.7")!.longContext!.rates.inputToken);
  expect(unitRates(h, rates, 100000).inputToken).toBe(models.models.find(m => m.id === "claude-haiku-5-5")!.rates.inputToken);
  expect(unitRates(h, rates, 100001).inputToken).toBe(models.models.find(m => m.id === "claude-haiku-5-5")!.longContext!.rates.inputToken);
  o.data.profile!.rates.outputToken = 3;
  expect(unitRates(o, rates, 300000).outputToken).toBe(3);
});
it("compares identical shared token workloads without splitting them or applying infrastructure free tiers", () => {
  const a = makeLLMProject("openai"),
    b = makeLLMProject("deepseek");
  a.nodes[1].data.profile!.rates = { inputToken: 2, outputToken: 10 };
  b.nodes[1].data.profile!.rates = { inputToken: 0.3, outputToken: 1.2 };
  a.workload.users = 1000;
  const r = compareStacks(a, b, a.workload, rates);
  expect(r.results[0].estimate.total).toBe(90);
  expect(r.results[1].estimate.total).toBe(12);
  expect(r.cheaper).toBe(1);
  expect(r.savings).toBe(78);
  a.workload.freeTier = false;
  expect(estimate(a, rates).total).toBe(90);
  expect(makeProject().workload.inputTokens).toBe(2000);
});
it("migrates old drafts, preserves all model and traffic settings, and rejects corrupt token inputs", () => {
  const p = makeLLMProject("anthropic");
  p.nodes[1].data.config.llmTrafficPercent = 40;
  expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  expect(
    parseComparisons([{ id: "saved:test", project: p }])[0].project,
  ).toEqual(p);
  const old = JSON.parse(JSON.stringify(makeProject()));
  delete old.workload.inputTokens;
  delete old.workload.llmCalls;
  old.nodes.forEach((n: any) => delete n.data.config.llmTrafficPercent);
  expect(parseProject(old).workload.inputTokens).toBe(2000);
  expect(parseProject(old).nodes[0].data.config.llmTrafficPercent).toBe(100);
  for (const bad of [-1, NaN, Infinity, null, 1000001])
    expect(() =>
      parseProject({ ...p, workload: { ...p.workload, inputTokens: bad } }),
    ).toThrow();
  expect(() =>
    parseProject({
      ...p,
      workload: { ...p.workload, cacheReadPercent: 80, cacheWritePercent: 30 },
    }),
  ).toThrow();
  expect(() => makeLLMProject("s3")).toThrow();
});
it("ships dated finite per-million rates for six providers and makes prices readable in the existing picker", () => {
  expect(new Set(models.models.map((m) => m.provider)).size).toBe(6);
  for (const kind of [
    "openai",
    "anthropic",
    "gemini",
    "deepseek",
    "mistral",
    "grok",
  ] as const)
    for (const plan of services[kind].plans) {
      expect(plan.llm?.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(planHighlights(plan)).toContain("/ 1M tokens");
      const p = makeLLMProject(kind, plan.id);
      expect(Number.isFinite(estimate(p, rates).total)).toBe(true);
    }
});
