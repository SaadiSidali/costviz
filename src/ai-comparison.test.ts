import { expect, it } from "vitest";
import {
  defaultSharedAITask,
  taskModels,
  sharedTaskProject,
  imageOutputBudget,
  validateSharedAITask,
  parseSavedAITaskComparison,
} from "./ai-comparison";
import { estimate, parseRates, parseProject, makeProject } from "./model";
import { aiBreakdown } from "./llm";
import snapshot from "../public/pricing.json";
const rates = parseRates(snapshot);
const open = taskModels("image").find(
  (m) => m.id === "openai|gpt-image-2.6-sunburst",
)!;
const google = taskModels("image").find(
  (m) => m.id === "gemini|gemini-nano-banana-3",
)!;
it("restores the complete task comparison and rejects corrupted saved assumptions", () => {
  const saved = {
    spec: { ...defaultSharedAITask, size: "2048", quality: "high" },
    left: open.id,
    right: google.id,
    overrides: [1234, null],
  };
  expect(parseSavedAITaskComparison(saved).overrides).toEqual([
    1234,
    undefined,
  ]);
  expect(parseSavedAITaskComparison(saved).spec.size).toBe("2048");
  for (const bad of [
    { ...saved, left: "missing-model" },
    { ...saved, overrides: [Infinity, null] },
    { ...saved, overrides: [null] },
    { ...saved, spec: { ...saved.spec, cacheWrite: 101 } },
    null,
  ])
    expect(() => parseSavedAITaskComparison(bad)).toThrow();
});
it("gives both image models the entire 1,000-image batch and shared prompt, with provider-specific output tokens", () => {
  const spec = { ...defaultSharedAITask };
  const a = sharedTaskProject(open, spec),
    b = sharedTaskProject(google, spec);
  for (const p of [a, b]) {
    expect(p.workload.users * p.workload.llmCalls).toBe(1000);
    expect(p.workload.inputTokens).toBe(200);
    expect(p.nodes[1].data.config.aiOutputImages).toBe(1);
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  }
  expect(a.nodes[1].data.config.aiImageOutputTokens).toBe(1449);
  expect(b.nodes[1].data.config.aiImageOutputTokens).toBe(1120);
  expect(estimate(a, rates).total).toBeCloseTo(44.47);
  expect(estimate(b, rates).total).toBeCloseTo(33.9);
  expect(estimate(a, rates).total - estimate(b, rates).total).toBeCloseTo(
    10.57,
  );
  expect(spec).toEqual(defaultSharedAITask);
});
it("maps exact shared dimensions and openly distinguishes unsupported quality matching", () => {
  expect(
    imageOutputBudget(open, { ...defaultSharedAITask, quality: "low" }).tokens,
  ).toBe(824);
  expect(
    imageOutputBudget(open, { ...defaultSharedAITask, quality: "high" }).tokens,
  ).toBe(1756);
  expect(
    imageOutputBudget(open, { ...defaultSharedAITask, size: "2048" }).tokens,
  ).toBe(2944);
  expect(
    imageOutputBudget(open, {
      ...defaultSharedAITask,
      size: "2048",
      quality: "max",
    }).tokens,
  ).toBe(14272);
  expect(
    imageOutputBudget(google, { ...defaultSharedAITask, quality: "max" })
      .tokens,
  ).toBe(1120);
  expect(
    imageOutputBudget(google, { ...defaultSharedAITask, size: "2048" }).tokens,
  ).toBe(1680);
  expect(imageOutputBudget(google, defaultSharedAITask).qualityMatched).toBe(
    false,
  );
});
it("scales shared attempts and inputs equally while keeping explicit token overrides separate", () => {
  const s = {
    ...defaultSharedAITask,
    steps: 2,
    inputImages: 1,
    visualTokens: 2000,
    searches: 1,
    searchPrice: 0.01,
    overhead: 5,
  };
  const a = sharedTaskProject(open, s, 1000),
    b = sharedTaskProject(google, s);
  expect(a.nodes[1].data.config.aiImageOutputTokens).toBe(1000);
  expect(b.nodes[1].data.config.aiImageOutputTokens).toBe(1120);
  for (const p of [a, b]) {
    const d = aiBreakdown(p.nodes[1], p.workload, rates);
    expect(d.calls).toBe(2000);
    expect(
      d.rows.find((r) => r.action === "Analyze input / reference images")
        ?.quantity,
    ).toBe(4000000);
    expect(d.rows.reduce((v, r) => v + r.cost, 0)).toBeCloseTo(
      estimate(p, rates).total,
    );
  }
  const zero = sharedTaskProject(open, { ...defaultSharedAITask, count: 0 });
  expect(estimate(zero, rates).total).toBe(0);
});
it("compares the same chat, document, coding and vision task across eligible routes without changing the builder", () => {
  const builder = makeProject(),
    before = JSON.stringify(builder);
  for (const task of ["chat", "coding", "document", "vision"] as const) {
    const options = taskModels(task),
      s = {
        ...defaultSharedAITask,
        task,
        outputTokens: 500,
        pages: 3,
        pageTokens: 600,
        inputImages: task === "vision" ? 2 : 0,
      };
    expect(options.some((m) => m.kind === "llama")).toBe(true);
    for (const m of options) {
      const p = sharedTaskProject(m, s);
      expect(p.nodes[1].data.profile?.aiTask).toBe(task);
      expect(p.nodes[1].data.config.aiPages).toBe(3);
      expect(Number.isFinite(estimate(p, rates).total)).toBe(true);
      expect(parseProject(p)).toEqual(p);
    }
  }
  expect(JSON.stringify(builder)).toBe(before);
});
it("rejects malformed task settings, unsupported image mappings and invalid overrides", () => {
  for (const value of [-1, NaN, Infinity, null, 1000001])
    expect(() =>
      validateSharedAITask({ ...defaultSharedAITask, count: value as number }),
    ).toThrow();
  for (const spec of [
    { ...defaultSharedAITask, count: 1.5 },
    { ...defaultSharedAITask, steps: 0 },
    { ...defaultSharedAITask, size: "4096" },
    { ...defaultSharedAITask, quality: "constructor" },
    { ...defaultSharedAITask, cacheRead: 80, cacheWrite: 30 },
  ])
    expect(() =>
      validateSharedAITask(spec as typeof defaultSharedAITask),
    ).toThrow();
  expect(() =>
    sharedTaskProject(taskModels("chat")[0], defaultSharedAITask),
  ).toThrow();
  expect(() =>
    sharedTaskProject(open, defaultSharedAITask, Infinity),
  ).toThrow();
  expect(() =>
    imageOutputBudget(
      { ...open, plan: { ...open.plan, id: "unknown" } },
      defaultSharedAITask,
    ),
  ).toThrow();
});
