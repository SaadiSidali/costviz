import type { ServiceConfig, Workload } from "../models/model";
import { defaultHostResources } from "./catalog";

export const limits = {
  users: [0, 1000000, 1000],
  downloads: [0, 100, 1],
  fileMB: [0.1, 100, 0.1],
  storageGB: [0, 10000, 10],
  requests: [0, 1000, 10],
  uploads: [0, 10000000, 10000],
  cacheHit: [0, 100, 1],
  uncertainty: [0, 50, 5],
  subscriptionPrice: [0, 1e9, 0.01],
  directCosts: [0, 1e9, 0.01],
  transactions: [0, 1e12, 1],
  customers: [0, 1e9, 1],
  monthlyBudget: [0, 1e9, 0.01],
  llmCalls: [0, 1000, 1],
  inputTokens: [0, 1000000, 100],
  outputTokens: [0, 1000000, 100],
  cacheReadPercent: [0, 100, 1],
  cacheWritePercent: [0, 100, 1],
} as const;
export const configLimits: Record<
  keyof ServiceConfig,
  [number, number, number]
> = {
  vcpu: [1, 512, 1],
  ramGB: [0.5, 4096, 0.5],
  memoryMB: [128, 10240, 128],
  durationMs: [1, 900000, 1],
  cpuMs: [1, 300000, 1],
  hourlyRate: [0, 100, 0.001],
  diskGB: [0, 100000, 1],
  diskRate: [0, 10, 0.001],
  nodeCount: [1, 100, 1],
  nodeHourly: [0, 100, 0.0001],
  scanGB: [0, 1e9, 1],
  llmTrafficPercent: [0, 100, 1],
  aiSteps: [1, 100, 1],
  aiPages: [0, 10000, 1],
  aiPageTokens: [0, 100000, 1],
  aiInputImages: [0, 100, 1],
  aiImageInputTokens: [0, 1000000, 1],
  aiOutputImages: [0, 100, 1],
  aiImageOutputTokens: [0, 1000000, 1],
  aiSearches: [0, 100, 1],
  aiSearchPrice: [0, 100, 0.001],
  aiOverheadPercent: [0, 100, 0.1],
};
export const defaultLLMWorkload = {
  llmCalls: 10,
  inputTokens: 2000,
  outputTokens: 500,
  cacheReadPercent: 0,
  cacheWritePercent: 0,
};
export const defaultWorkload: Workload = {
  ...defaultLLMWorkload,
  users: 50000,
  downloads: 10,
  fileMB: 5,
  storageGB: 500,
  requests: 100,
  uploads: 50000,
  cacheHit: 85,
  uncertainty: 20,
  subscriptionPrice: 0,
  directCosts: 0,
  transactions: 0,
  customers: 0,
  monthlyBudget: 0,
  freeTier: true,
};
export const defaultAIConfig = {
  aiSteps: 1,
  aiPages: 1,
  aiPageTokens: 500,
  aiInputImages: 0,
  aiImageInputTokens: 1000,
  aiOutputImages: 1,
  aiImageOutputTokens: 1120,
  aiSearches: 0,
  aiSearchPrice: 0.01,
  aiOverheadPercent: 0,
};
export const defaultConfig: ServiceConfig = {
  ...defaultAIConfig,
  ...defaultHostResources,
  memoryMB: 512,
  durationMs: 200,
  cpuMs: 10,
  hourlyRate: 0.025,
  diskGB: 20,
  diskRate: 0.115,
  nodeCount: 3,
  nodeHourly: 0.0416,
  scanGB: 1000,
  llmTrafficPercent: 100,
};

export const llmLabels = {
  llmCalls: "AI tasks per user / month",
  inputTokens: "Prompt text tokens per model step",
  outputTokens: "Text output tokens per step (incl. reasoning)",
  cacheReadPercent: "Input served from cache · %",
  cacheWritePercent: "Input written to cache · %",
};

export const primarySliders = [
  { label: "Active users", field: "users", compact: true },
  { label: "Downloads per user", field: "downloads", suffix: "/ mo" },
  { label: "Average file size", field: "fileMB", suffix: "MB" },
] as const;
export const advancedSliders = [
  { label: "Object storage (total)", field: "storageGB", suffix: "GB" },
  { label: "API requests per user", field: "requests" },
  { label: "Upload operations", field: "uploads", compact: true },
  { label: "CloudFront cache hit rate", field: "cacheHit", suffix: "%" },
  { label: "Traffic variation", field: "uncertainty", suffix: "%" },
] as const;
