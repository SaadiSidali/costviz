import type { ServiceConfig } from "../models/model";
import { defaultLLMWorkload } from "./defaults";
import { Task, type ValueOf } from "./values";
export type SharedAITask = {
  task: ValueOf<typeof Task>;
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
  task: Task.image,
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
export function taskDefaults(task: SharedAITask["task"]) {
  return {
    task,
    outputTokens: task === Task.image ? 0 : defaultLLMWorkload.outputTokens,
    inputImages: task === Task.vision ? 1 : 0,
  };
}
export const aiTasks = [
  {
    value: Task.chat,
    label: "Chat / customer support",
    description: "Read the prompt and conversation, then generate a reply.",
  },
  {
    value: Task.coding,
    label: "Coding / agent workflow",
    description:
      "Repeat model calls for planning, tools, review and retries. Enter the full prompt/output per step.",
  },
  {
    value: Task.document,
    label: "Summarize or extract from documents",
    description:
      "Add page text to every model step. OCR, retrieval, embedding and file storage need separate budgets.",
  },
  {
    value: Task.vision,
    label: "Understand an image",
    description:
      "Analyze input images and return text. Visual tokens depend on model, resolution and detail.",
  },
  {
    value: Task.image,
    label: "Create or edit an image",
    description:
      "Bill generated image tokens separately from prompt text, reference images and any text response.",
  },
];
export function workflowFields(t: ValueOf<typeof Task>, customSearch: boolean) {
  const fields: [keyof ServiceConfig, string][] = [
    ["aiSteps", "Model steps per task (include retries)"],
  ];
  if (t === Task.document)
    fields.push(
      ["aiPages", "Document pages per model step"],
      ["aiPageTokens", "Text tokens per page (estimate)"],
    );
  if (t === Task.vision || t === Task.image)
    fields.push(
      [
        "aiInputImages",
        t === Task.image
          ? "Reference images per step (0 for text-only creation)"
          : "Images analyzed per step",
      ],
      ["aiImageInputTokens", "Input tokens per image (estimate)"],
    );
  if (t === Task.image)
    fields.push(
      ["aiOutputImages", "Images generated per step"],
      ["aiImageOutputTokens", "Output image tokens per image"],
    );
  fields.push(["aiSearches", "Search / tool operations per model step"]);
  if (customSearch)
    fields.push(["aiSearchPrice", "Assumed USD per search / tool operation"]);
  fields.push([
    "aiOverheadPercent",
    "Routing / funding overhead · % (assumption)",
  ]);
  return fields;
}
export const maximums = {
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
export function comparisonFields(spec: SharedAITask) {
  const controls: [keyof SharedAITask, string, number, number][] = [
    ["inputTokens", "Prompt text tokens per attempt", 0, maximums.inputTokens],
    [
      "outputTokens",
      "Text / reasoning output tokens per attempt",
      0,
      maximums.outputTokens,
    ],
    [
      "steps",
      "Attempts per requested result (include retries)",
      1,
      maximums.steps,
    ],
    ["cacheRead", "Prompt text read from cache · %", 0, 100 - spec.cacheWrite],
    ["cacheWrite", "Prompt text written to cache · %", 0, 100 - spec.cacheRead],
  ];
  if (spec.task === Task.document)
    controls.push(
      ["pages", "Document pages per attempt", 0, maximums.pages],
      ["pageTokens", "Text tokens per page", 0, maximums.pageTokens],
    );
  if (spec.task === Task.vision || spec.task === Task.image)
    controls.push(
      [
        "inputImages",
        spec.task === Task.image
          ? "Reference images per attempt (0 for creation)"
          : "Images analyzed per attempt",
        0,
        maximums.inputImages,
      ],
      [
        "visualTokens",
        "Visual input tokens per image (planning assumption)",
        0,
        maximums.visualTokens,
      ],
    );
  controls.push(
    ["searches", "Search operations per attempt", 0, maximums.searches],
    [
      "searchPrice",
      "USD per search when no route price is listed",
      0,
      maximums.searchPrice,
    ],
    [
      "overhead",
      "Routing / funding overhead · % (assumption)",
      0,
      maximums.overhead,
    ],
  );
  return controls;
}
export const qualityOptions = (
  [
    "low",
    "medium",
    "high",
    "xhigh",
    "max",
  ] as const satisfies readonly SharedAITask["quality"][]
).map((q) => ({
  value: q,
  label: q[0].toUpperCase() + q.slice(1),
  description:
    "Applied where the provider exposes this quality setting. Review the mapping in each card.",
}));
export const imageSizeOptions = [
  {
    value: "1024" as const satisfies SharedAITask["size"],
    label: "1K square · 1024 × 1024",
    description: "Exact shared dimensions for every image generator.",
  },
  {
    value: "2048" as const satisfies SharedAITask["size"],
    label: "2K square · 2048 × 2048",
    description:
      "Exact shared dimensions; provider-specific output tokens change automatically.",
  },
];

export const draftOptions = [
  {
    value: "",
    label: "Working draft",
    description:
      "A separate unsaved comparison. Choosing it keeps the current settings without changing saved comparisons.",
  },
];
