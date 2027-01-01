import { expect, it } from "vitest";
import {
  makeLLMProject,
  estimate,
  parseRates,
  parseProject,
  makeProject,
  makeNode,
  defaultAIConfig,
} from "../models/model";
import { aiBreakdown, aiPromptTokens } from "../utils/ai/llm";
import { services, defaultProfile } from "../config/catalog";
import oldModels from "../../public/llm-pricing.json";
import additions from "../../public/ai-additions.json";
import snapshot from "../../public/pricing.json";
const rates = parseRates(snapshot);
it("retains every old model and adds the requested frontier, image and Llama routes", () => {
  for (const old of oldModels.models) {
    const service = Object.values(services).find(
      (s) =>
        s.provider === old.provider &&
        s.billing === "llm" &&
        s.plans.some((p) => p.id === old.id),
    );
    expect(service?.plans.find((p) => p.id === old.id)?.rates).toEqual(
      old.rates,
    );
  }
  expect(services.llama.plans).toHaveLength(3);
  expect(services.openrouter.plans).toHaveLength(8);
  for (const e of additions.entries) {
    const p = makeLLMProject(e.service as "openai", e.id);
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(Number.isFinite(estimate(p, rates).total)).toBe(true);
  }
});
it("shows the same action costs billed by the monthly estimate, including retries, search and overhead", () => {
  const p = makeLLMProject("openai");
  p.workload.users = 1;
  p.workload.llmCalls = 1;
  const n = p.nodes[1];
  n.data.profile!.rates = { inputToken: 2, outputToken: 10 };
  n.data.config.aiSteps = 3;
  n.data.config.aiSearches = 2;
  n.data.config.aiOverheadPercent = 10;
  const d = aiBreakdown(n, p.workload, rates);
  expect(d.calls).toBe(3);
  expect(d.total).toBeCloseTo((0.009 * 3 + 0.01 * 6) * 1.1);
  expect(d.rows.reduce((s, r) => s + r.cost, 0)).toBeCloseTo(d.total);
  expect(estimate(p, rates).items[0].ai).toBeCloseTo(d.total);
  expect(aiBreakdown(n, p.workload, rates, 1.2).total).toBeCloseTo(
    d.total * 1.2,
  );
});
it("bills documents and image inputs once, and uses combined prompt length for context tiers", () => {
  const p = makeLLMProject("openai");
  const n = p.nodes[1];
  p.workload.users = 1;
  p.workload.llmCalls = 1;
  n.data.profile!.aiTask = "document";
  n.data.config.aiPages = 600;
  n.data.config.aiPageTokens = 500;
  expect(aiPromptTokens(n, p.workload)).toBe(302000);
  expect(aiBreakdown(n, p.workload, rates).longContext).toBe(true);
  n.data.profile!.aiTask = "vision";
  n.data.config.aiInputImages = 2;
  n.data.config.aiImageInputTokens = 1000;
  const d = aiBreakdown(n, p.workload, rates);
  expect(d.promptTokens).toBe(4000);
  expect(
    d.rows.find((r) => r.action === "Analyze input / reference images")
      ?.quantity,
  ).toBe(2000);
  expect(
    d.rows.find((r) => r.action === "Read uncached prompt / document text")
      ?.quantity,
  ).toBe(2000);
});
it("separates generated image tokens from text and references at their published prices", () => {
  const p = makeLLMProject("gemini", "gemini-nano-banana-3");
  p.workload.users = 1;
  p.workload.llmCalls = 1;
  const n = p.nodes[1];
  n.data.profile!.rates = { inputToken: 1.5, outputToken: 7.5, imageOutputToken: 30 };
  n.data.config.aiInputImages = 0;
  n.data.config.aiOutputImages = 2;
  n.data.config.aiImageOutputTokens = 1120;
  const d = aiBreakdown(n, p.workload, rates);
  expect(d.total).toBeCloseTo(0.003 + 0.00375 + 2 * 0.0336);
  n.data.config.aiImageOutputTokens = 1680;
  expect(aiBreakdown(n, p.workload, rates).total).toBeCloseTo(
    0.003 + 0.00375 + 2 * 0.0504,
  );
  const open = makeLLMProject("openai", "gpt-image-2.6-sunburst");
  open.workload.users = 1;
  open.workload.llmCalls = 1;
  expect(
    aiBreakdown(open.nodes[1], open.workload, rates).rows.find(
      (r) => r.action === "Generate reply / code / reasoning",
    )?.quantity,
  ).toBe(0);
});
it("migrates old AI configuration and validates task compatibility without losing legacy drafts", () => {
  const p = makeLLMProject("anthropic");
  const raw = JSON.parse(JSON.stringify(p));
  for (const n of raw.nodes)
    for (const key of Object.keys(defaultAIConfig)) delete n.data.config[key];
  expect(parseProject(raw).nodes[1].data.config.aiSteps).toBe(1);
  for (const task of ["video", "image"])
    expect(() =>
      parseProject({
        ...p,
        nodes: p.nodes.map((n) =>
          n.id === "users"
            ? n
            : {
                ...n,
                data: {
                  ...n.data,
                  profile: { ...n.data.profile, aiTask: task },
                },
              },
        ),
      }),
    ).toThrow();
  const n = p.nodes[1];
  n.data.profile!.aiTask = "document";
  const image = makeLLMProject("openai", "gpt-image-2.6-sunburst");
  image.nodes[1].data.profile!.aiTask = "chat";
  expect(() => parseProject(image)).toThrow();
  n.data.config.aiPages = 12;
  expect(parseProject(p).nodes[1].data.profile?.aiTask).toBe("document");
  for (const value of [-1, Infinity, null])
    expect(() =>
      parseProject({
        ...p,
        nodes: p.nodes.map((n) =>
          n.id === "users"
            ? n
            : {
                ...n,
                data: {
                  ...n.data,
                  config: { ...n.data.config, aiPages: value },
                },
              },
        ),
      }),
    ).toThrow();
});
it("keeps ChatGPT subscription seats separate from token workloads", () => {
  const p = makeProject("blank"),
    n = makeNode("chatgpt", { x: 0, y: 0 });
  n.data.profile = defaultProfile("chatgpt");
  n.data.config.nodeCount = 3;
  p.nodes.push(n);
  expect(estimate(p, rates).total).toBe(60);
  p.workload.users = 1000000;
  p.workload.llmCalls = 1000;
  expect(estimate(p, rates).total).toBe(60);
  expect(parseProject(p)).toEqual(p);
});
