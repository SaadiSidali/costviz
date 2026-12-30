import { services, serviceIds } from "./catalog";
import type { ServiceId, Plan, ServiceProfile } from "./catalog";
import { makeLLMProject, defaultWorkload, configLimits } from "./model";
import { aiTasks } from "./llm";
import { aiBreakdown } from "./llm";
import type { Rates } from "./model";
import imageReference from "../public/image-comparison.json";

export type SharedAITask = {
  task: NonNullable<ServiceProfile["aiTask"]>;
  count: number;
  steps: number;
  inputTokens: number;
  outputTokens: number;
  size: "1024" | "2048";
  quality: "low" | "medium" | "high" | "xhigh" | "max";
  pages: number;
  pageTokens: number;
  inputImages: number;
  visualTokens: number;
  searches: number;
  searchPrice: number;
  overhead: number;
  cacheRead: number;
  cacheWrite: number;
};
export const defaultSharedAITask: SharedAITask = {
  task: "image",
  count: 1000,
  steps: 1,
  inputTokens: 200,
  outputTokens: 0,
  size: "1024",
  quality: "medium",
  pages: 1,
  pageTokens: 500,
  inputImages: 0,
  visualTokens: 1000,
  searches: 0,
  searchPrice: 0.01,
  overhead: 0,
  cacheRead: 0,
  cacheWrite: 0,
};
export type AIModelChoice = { id: string; kind: ServiceId; plan: Plan };
export function taskModels(task: SharedAITask["task"]): AIModelChoice[] {
  return serviceIds
    .filter((kind) => services[kind].billing === "llm")
    .flatMap((kind) =>
      services[kind].plans
        .filter((plan) =>
          task === "image"
            ? plan.rates.imageOutputToken !== undefined
            : plan.rates.imageOutputToken === undefined &&
              (task !== "vision" || plan.llm?.vision),
        )
        .map((plan) => ({ id: `${kind}|${plan.id}`, kind, plan })),
    );
}
export function validateSharedAITask(s: SharedAITask) {
  if (
    !aiTasks.some((t) => t.value === s.task) ||
    !Object.hasOwn(imageReference.openai, s.size) ||
    !Object.hasOwn(imageReference.openai[s.size], s.quality)
  )
    throw Error("Invalid shared AI task.");
  const maximums = {
    count: 1000000,
    steps: 100,
    inputTokens: 1000000,
    outputTokens: 1000000,
    pages: 10000,
    pageTokens: 100000,
    inputImages: 100,
    visualTokens: 1000000,
    searches: 100,
    searchPrice: 100,
    overhead: 100,
    cacheRead: 100,
    cacheWrite: 100,
  };
  for (const [key, max] of Object.entries(maximums)) {
    const v = s[key as keyof typeof maximums];
    if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < 0 ||
      v > max ||
      (!["searchPrice", "overhead", "cacheRead", "cacheWrite"].includes(key) &&
        !Number.isInteger(v))
    )
      throw Error("Shared AI task values are invalid.");
  }
  if (s.steps < 1 || s.cacheRead + s.cacheWrite > 100)
    throw Error("Invalid attempts or cache allocation.");
}
export function imageOutputBudget(choice: AIModelChoice, s: SharedAITask) {
  if (
    choice.kind === "openai" &&
    ["gpt-image-2.6-sunburst", "gpt-image-2.6-flare"].includes(choice.plan.id)
  )
    return {
      tokens: imageReference.openai[s.size][s.quality],
      mapping: `${s.size} × ${s.size} · ${s.quality} quality`,
      source: imageReference.openaiSource,
      qualityMatched: true,
    };
  if (
    choice.kind === "gemini" &&
    ["gemini-nano-banana-3", "gemini-nano-banana-2.1"].includes(choice.plan.id)
  )
    return {
      tokens: imageReference.google[s.size],
      mapping: `${s.size} × ${s.size} · native quality (no equivalent quality selector)`,
      source: imageReference.googleSource,
      qualityMatched: false,
    };
  throw Error("This model needs a documented image size/quality mapping.");
}
export function sharedTaskProject(
  choice: AIModelChoice,
  s: SharedAITask,
  tokenOverride?: number,
) {
  validateSharedAITask(s);
  if (!taskModels(s.task).some((m) => m.id === choice.id))
    throw Error("Model does not support the shared task.");
  if (
    tokenOverride !== undefined &&
    (!Number.isInteger(tokenOverride) ||
      !Number.isFinite(tokenOverride) ||
      tokenOverride < 0 ||
      tokenOverride > configLimits.aiImageOutputTokens[1])
  )
    throw Error("Image token override is invalid.");
  const p = makeLLMProject(choice.kind, choice.plan.id),
    n = p.nodes[1];
  p.workload = {
    ...defaultWorkload,
    users: s.count,
    llmCalls: 1,
    inputTokens: s.inputTokens,
    outputTokens: s.outputTokens,
    cacheReadPercent: s.cacheRead,
    cacheWritePercent: s.cacheWrite,
    uncertainty: 0,
  };
  n.data.profile = { ...n.data.profile!, aiTask: s.task };
  n.data.config = {
    ...n.data.config,
    llmTrafficPercent: 100,
    aiSteps: s.steps,
    aiPages: s.pages,
    aiPageTokens: s.pageTokens,
    aiInputImages: s.inputImages,
    aiImageInputTokens: s.visualTokens,
    aiOutputImages: 1,
    aiImageOutputTokens:
      s.task === "image"
        ? (tokenOverride ?? imageOutputBudget(choice, s).tokens)
        : n.data.config.aiImageOutputTokens,
    aiSearches: s.searches,
    aiSearchPrice: s.searchPrice,
    aiOverheadPercent: s.overhead,
  };
  return p;
}

export type AIComparisonEntry = {
  key: string;
  modelId: string;
  tokenOverride?: number;
};
export function defaultComparisonEntries(
  task: SharedAITask["task"],
): AIComparisonEntry[] {
  const choices = taskModels(task);
  const preferred = [
    choices.find((m) => m.kind === "openai") ?? choices[0],
    choices.find((m) => m.kind === "gemini") ?? choices[1],
  ];
  return preferred.map((m, i) => ({ key: `model-${i + 1}`, modelId: m.id }));
}
export function compatibleComparisonEntries(
  entries: AIComparisonEntry[],
  task: SharedAITask["task"],
): AIComparisonEntry[] {
  const choices = taskModels(task),
    target = Math.min(entries.length, choices.length);
  const retained: AIComparisonEntry[] = entries
    .filter((e) => choices.some((m) => m.id === e.modelId))
    .map((e) => ({ ...e, tokenOverride: undefined }));
  const order = [
    ...defaultComparisonEntries(task).map(
      (e) => choices.find((m) => m.id === e.modelId)!,
    ),
    ...choices,
  ];
  for (const m of order) {
    if (retained.length >= target) break;
    if (retained.some((e) => e.modelId === m.id)) continue;
    let key = `model-${retained.length + 1}`;
    while (retained.some((e) => e.key === key)) key += "-new";
    retained.push({ key, modelId: m.id });
  }
  return retained;
}
export function rankedTaskModels(
  entries: AIComparisonEntry[],
  spec: SharedAITask,
  rates?: Rates,
) {
  const choices = taskModels(spec.task);
  return entries
    .map((entry, index) => {
      const model = choices.find((m) => m.id === entry.modelId);
      if (!model) throw Error("Unsupported comparison model.");
      const project = sharedTaskProject(model, spec, entry.tokenOverride);
      return {
        entry,
        model,
        project,
        index,
        budget: rates
          ? aiBreakdown(project.nodes[1], project.workload, rates)
          : undefined,
        mapping:
          spec.task === "image" ? imageOutputBudget(model, spec) : undefined,
      };
    })
    .sort(
      (a, b) =>
        (a.budget?.total ?? Infinity) - (b.budget?.total ?? Infinity) ||
        a.index - b.index,
    );
}
export function parseSavedAITaskComparison(value: unknown) {
  if (!value || typeof value !== "object")
    throw Error("Invalid AI comparison.");
  const d = value as {
    spec: SharedAITask;
    left: string;
    right: string;
    overrides: [number | null, number | null];
    models?: { key: string; modelId: string; tokenOverride?: number | null }[];
  };
  if (!d.spec || typeof d.spec !== "object")
    throw Error("Invalid AI comparison task.");
  validateSharedAITask(d.spec);
  const ids = taskModels(d.spec.task).map((m) => m.id);
  const validOverride = (v: unknown) =>
    v === undefined ||
    v === null ||
    (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 1000000);
  let entries: AIComparisonEntry[];
  if (d.models !== undefined) {
    if (
      !Array.isArray(d.models) ||
      d.models.length < 2 ||
      // Legacy comparisons may contain the same model twice with different overrides.
      d.models.length > Math.max(2, ids.length + 1) ||
      d.models.some(
        (e) =>
          !e ||
          typeof e.key !== "string" ||
          !/^[a-zA-Z0-9:_-]{1,100}$/.test(e.key) ||
          !ids.includes(e.modelId) ||
          !validOverride(e.tokenOverride),
      ) ||
      new Set(d.models.map((e) => e.key)).size !== d.models.length
    )
      throw Error("Invalid AI comparison models.");
    entries = d.models.map((e) => ({
      key: e.key,
      modelId: e.modelId,
      tokenOverride: e.tokenOverride ?? undefined,
    }));
  } else {
    if (
      !ids.includes(d.left) ||
      !ids.includes(d.right) ||
      !Array.isArray(d.overrides) ||
      d.overrides.length !== 2 ||
      !d.overrides.every(validOverride)
    )
      throw Error("Invalid legacy AI comparison.");
    entries = [
      {
        key: "model-1",
        modelId: d.left,
        tokenOverride: d.overrides[0] ?? undefined,
      },
      {
        key: "model-2",
        modelId: d.right,
        tokenOverride: d.overrides[1] ?? undefined,
      },
    ];
  }
  return {
    spec: { ...d.spec },
    models: entries,
  };
}

export type NamedAIComparison = {
  id: string;
  name: string;
  comparison: ReturnType<typeof parseSavedAITaskComparison>;
};
export function parseNamedAIComparisons(value: unknown) {
  if (!value || typeof value !== "object")
    throw Error("Invalid saved AI comparisons.");
  const d = value as { activeId: string | null; items: NamedAIComparison[] };
  if (
    !Array.isArray(d.items) ||
    (d.activeId !== null && typeof d.activeId !== "string")
  )
    throw Error("Invalid saved AI comparison library.");
  const ids = new Set<string>(),
    names = new Set<string>();
  const items = d.items.map((item) => {
    if (
      !item ||
      typeof item.id !== "string" ||
      !/^[a-zA-Z0-9:_-]{1,100}$/.test(item.id) ||
      ids.has(item.id) ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      item.name.trim().length > 100 ||
      names.has(item.name.trim().toLowerCase())
    )
      throw Error("Saved AI comparison name or ID is invalid.");
    ids.add(item.id);
    names.add(item.name.trim().toLowerCase());
    return {
      id: item.id,
      name: item.name.trim(),
      comparison: parseSavedAITaskComparison(item.comparison),
    };
  });
  if (d.activeId !== null && !ids.has(d.activeId))
    throw Error("Active AI comparison is missing.");
  return { activeId: d.activeId, items };
}
export function saveNamedAIComparison(
  items: NamedAIComparison[],
  id: string,
  name: string,
  comparison: unknown,
) {
  const next = [
    ...items.filter((item) => item.id !== id),
    { id, name, comparison: parseSavedAITaskComparison(comparison) },
  ];
  const parsed = parseNamedAIComparisons({ activeId: id, items: next });
  // Keep renamed and updated comparisons in their existing list position.
  return items.some((item) => item.id === id)
    ? items.map((item) =>
        item.id === id ? parsed.items.find((next) => next.id === id)! : item,
      )
    : parsed.items;
}
