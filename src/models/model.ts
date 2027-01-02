import {
  limits,
  configLimits,
  defaultWorkload,
  defaultConfig,
  defaultLLMWorkload,
  defaultAIConfig,
} from "../config/defaults";
export {
  limits,
  configLimits,
  defaultWorkload,
  defaultConfig,
  defaultLLMWorkload,
  defaultAIConfig,
} from "../config/defaults";
import { parseContainers, type Container } from "../utils/containers";
import { ProjectLimits } from "../config/values";
import type { Edge, Node } from "@xyflow/react";

import {
  serviceIds,
  services,
  defaultProfile,
  providers,
  rateLabels,
  planOf,
  profileOf,
  defaultHostResources,
  hostingProviders,
} from "../config/catalog";
import type { Kind, ServiceId, ServiceProfile, UnitRates } from "../config/catalog";
import { parseRoute } from "../utils/pricing/network";
import { databaseEngine, readReplicaLimit } from "../utils/database";
import type { DatabaseTopology } from "../utils/database";
export { serviceIds, services } from "../config/catalog";
export type { Kind, ServiceId } from "../config/catalog";
export { estimate, tieredCost } from "../utils/pricing/estimate";
import { estimate } from "../utils/pricing/estimate";
export type ServiceConfig = {
  vcpu: number;
  ramGB: number;
  memoryMB: number;
  durationMs: number;
  cpuMs: number;
  hourlyRate: number;
  diskGB: number;
  diskRate: number;
  nodeCount: number;
  nodeHourly: number;
  scanGB: number;
  llmTrafficPercent: number;
  aiSteps: number;
  aiPages: number;
  aiPageTokens: number;
  aiInputImages: number;
  aiImageInputTokens: number;
  aiOutputImages: number;
  aiImageOutputTokens: number;
  aiSearches: number;
  aiSearchPrice: number;
  aiOverheadPercent: number;
};
export const allocationKeys = ["Environment", "Project", "Team", "Feature"] as const;
export type AllocationKey = typeof allocationKeys[number];

export type StackNode = Node<
  {
    kind: Kind;
    config: ServiceConfig;
    profile?: ServiceProfile;
    group?: number;
    dragLocked?: boolean;
    allocation?: Partial<Record<AllocationKey, string>>;
    containers?: Container[];
    database?: DatabaseTopology;
    cost?: number;
    detail?: string;
    replicaOf?: string;
    replicaCount?: number;
  },
  "service"
>;
export type Workload = {
  users: number;
  downloads: number;
  fileMB: number;
  storageGB: number;
  requests: number;
  uploads: number;
  cacheHit: number;
  uncertainty: number;
  subscriptionPrice: number;
  directCosts: number;
  transactions: number;
  customers: number;
  monthlyBudget: number;
  freeTier: boolean;
  llmCalls: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadPercent: number;
  cacheWritePercent: number;
};
export type Project = {
  version: 1;
  name: string;
  nodes: StackNode[];
  edges: Edge[];
  workload: Workload;
  environmentBudgets?: Record<string, number>;
};
export type Rates = {
  checkedAt: string;
  region: string;
  currency: string;
  s3: {
    storage: number;
    getPerMillion: number;
    putPerMillion: number;
    freeEgressGB: number;
  };
  r2: {
    storage: number;
    readPerMillion: number;
    writePerMillion: number;
    freeStorageGB: number;
    freeReads: number;
    freeWrites: number;
  };
  cloudfront: {
    httpsPerMillion: number;
    freeEgressGB: number;
    freeRequests: number;
  };
  lambda: {
    requestPerMillion: number;
    gbSecond: number;
    freeRequests: number;
    freeGBSeconds: number;
  };
  workers: {
    monthly: number;
    requestPerMillion: number;
    cpuMsPerMillion: number;
    includedRequests: number;
    includedCpuMs: number;
  };
  eks: { controlPlaneHourly: number };
  sources: { name: string; url: string }[];
};
export function makeNode(
  kind: Kind,
  position: { x: number; y: number },
  id: string = kind,
): StackNode {
  return {
    id,
    type: "service",
    position,
    deletable: kind !== "users",
    data: {
      kind,
      config: {
        ...defaultConfig,
        ...services[kind].plans[0]?.resources,
        diskGB:
          services[kind].plans[0]?.resources?.diskGB ??
          Math.max(
            defaultConfig.diskGB,
            services[kind].plans[0]?.minimumDiskGB ?? 0,
          ),
        nodeCount: kind === "eks" ? 3 : 1,
      },
    },
  };
}
export function makeProject(
  template: "aws" | "edge" | "kubernetes" | "blank" = "aws",
): Project {
  const nodes = [makeNode("users", { x: 20, y: 155 })];
  const edges: Edge[] = [];
  const link = (source: string, target: string) =>
    edges.push({
      id: `${source}-${target}`,
      source,
      target,
      type: "smoothstep",
    });
  if (template === "aws") {
    nodes.push(
      makeNode("cloudfront", { x: 295, y: 40 }),
      makeNode("s3", { x: 580, y: 40 }),
      makeNode("lambda", { x: 295, y: 265 }),
      makeNode("postgres", { x: 580, y: 265 }),
    );
    link("users", "cloudfront");
    link("cloudfront", "s3");
    link("users", "lambda");
    link("lambda", "postgres");
  } else if (template === "edge") {
    nodes.push(
      makeNode("workers", { x: 295, y: 155 }),
      makeNode("r2", { x: 580, y: 155 }),
    );
    link("users", "workers");
    link("workers", "r2");
  } else if (template === "kubernetes") {
    nodes.push(
      makeNode("eks", { x: 295, y: 155 }),
      makeNode("postgres", { x: 580, y: 40 }),
      makeNode("s3", { x: 580, y: 265 }),
    );
    link("users", "eks");
    link("eks", "postgres");
    link("eks", "s3");
  }
  const names = {
    aws: "My first stack",
    edge: "The edge stack",
    kubernetes: "Kubernetes stack",
    blank: "Untitled stack",
  };
  return {
    version: 1,
    name: names[template],
    nodes,
    edges,
    workload: { ...defaultWorkload },
  };
}
export type CostItem = {
  id: string;
  kind: Kind;
  planning: boolean;
  total: number;
  storage: number;
  requests: number;
  compute: number;
  ai: number;
  bandwidth: number;
  detail: string;
};
export type Estimate = {
  routes: import("../utils/pricing/network").RouteEstimate[];
  items: CostItem[];
  total: number;
  egressGB: number;
  downloads: number;
  apiRequests: number;
  ingressGB: number;
  cached: boolean;
};
export function estimateRange(project: Project, rates: Rates) {
  return {
    low: estimate(project, rates, 1 - project.workload.uncertainty / 100).total,
    high: estimate(project, rates, 1 + project.workload.uncertainty / 100)
      .total,
  };
}
export type DeliveryPreset =
  | "s3-cdn"
  | "s3-direct"
  | "r2"
  | "azureblob"
  | "gcs"
  | "hetznerobject"
  | "contaboobject";
export function makeDeliveryProject(preset: DeliveryPreset): Project {
  const project = makeProject("blank");
  const bucket = preset === "s3-cdn" || preset === "s3-direct" ? "s3" : preset;
  project.name =
    preset === "s3-cdn"
      ? "S3 + CloudFront"
      : preset === "s3-direct"
        ? "Direct S3"
        : services[bucket].name;
  project.nodes.push(makeNode(bucket, { x: 580, y: 155 }));
  if (preset === "s3-cdn") {
    project.nodes.push(makeNode("cloudfront", { x: 295, y: 155 }));
    project.edges.push(
      {
        id: "users-cloudfront",
        source: "users",
        target: "cloudfront",
        type: "smoothstep",
      },
      {
        id: "cloudfront-s3",
        source: "cloudfront",
        target: "s3",
        type: "smoothstep",
      },
    );
  } else {
    project.edges.push({
      id: `users-${bucket}`,
      source: "users",
      target: bucket,
      type: "smoothstep",
    });
  }
  return project;
}
export function makeLLMProject(
  kind: ServiceId,
  planId = services[kind].plans[0]?.id,
): Project {
  if (
    services[kind].billing !== "llm" ||
    !services[kind].plans.some((p) => p.id === planId)
  )
    throw Error("Choose a supported LLM model.");
  const project = makeProject("blank"),
    node = makeNode(kind, { x: 400, y: 150 });
  node.data.profile = { ...defaultProfile(kind), plan: planId };
  project.name = `${services[kind].name} · ${planOf(kind, node.data.profile).name}`;
  project.nodes.push(node);
  project.edges.push({
    id: `users-${node.id}`,
    source: "users",
    target: node.id,
    type: "smoothstep",
  });
  return project;
}
export function compareStacks(
  first: Project,
  second: Project,
  workload: Workload,
  rates: Rates,
) {
  const results = [first, second].map((stack) => {
    const project = { ...stack, workload };
    return {
      project,
      estimate: estimate(project, rates),
      range: estimateRange(project, rates),
    };
  });
  const [a, b] = results.map((r) => r.estimate.total);
  // Treat estimates that round to the same displayed cent as a tie.
  const cheaper =
    Math.round(a * 100) === Math.round(b * 100) ? null : a < b ? 0 : 1;
  const savings = cheaper === null ? 0 : Math.abs(a - b);
  return {
    results,
    cheaper,
    savings,
    percent: Math.max(a, b) > 0 ? (savings / Math.max(a, b)) * 100 : 0,
  };
}
export type SavedComparison = {
  id: string;
  project: Project;
  quote?: { date: string; monthly: number; actual?: number; units?: Record<string, Partial<UnitRates>> };
};
export function parseComparisons(value: unknown): SavedComparison[] {
  if (!Array.isArray(value)) throw new Error("Saved comparisons are invalid.");
  const ids = new Set<string>();
  return value.map((item) => {
    if (
      !item ||
      typeof item.id !== "string" ||
      !item.id.startsWith("saved:") ||
      item.id.length > 100 ||
      ids.has(item.id)
    )
      throw new Error("Saved comparisons are invalid.");
    ids.add(item.id);
    const saved: SavedComparison = { id: item.id, project: parseProject(item.project) };
    const quote = item.quote;
    if (quote && typeof quote.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(quote.date) &&
        Number.isFinite(quote.monthly) && quote.monthly >= 0)
      saved.quote = { date: quote.date, monthly: quote.monthly };
    if (saved.quote && Number.isFinite(quote.actual) && quote.actual >= 0)
      saved.quote.actual = quote.actual;
    if (saved.quote && quote.units && typeof quote.units === "object") {
      const units = Object.fromEntries(saved.project.nodes.flatMap(node => {
        const row = quote.units[node.id];
        if (!row || typeof row !== "object" || Array.isArray(row)) return [];
        const fields = Object.entries(row).filter(([key, price]) =>
          Object.hasOwn(rateLabels, key) && typeof price === "number" && Number.isFinite(price) && price >= 0);
        return fields.length ? [[node.id, Object.fromEntries(fields)]] : [];
      }));
      if (Object.keys(units).length) saved.quote.units = units;
    }
    return saved;
  });
}
export function parseRates(value: unknown): Rates {
  if (!value || typeof value !== "object")
    throw new Error("Pricing data is invalid.");
  const r = value as Rates;
  const required = {
    s3: ["storage", "getPerMillion", "putPerMillion", "freeEgressGB"],
    r2: [
      "storage",
      "readPerMillion",
      "writePerMillion",
      "freeStorageGB",
      "freeReads",
      "freeWrites",
    ],
    cloudfront: ["httpsPerMillion", "freeEgressGB", "freeRequests"],
    lambda: ["requestPerMillion", "gbSecond", "freeRequests", "freeGBSeconds"],
    workers: [
      "monthly",
      "requestPerMillion",
      "cpuMsPerMillion",
      "includedRequests",
      "includedCpuMs",
    ],
    eks: ["controlPlaneHourly"],
  };
  for (const [section, fields] of Object.entries(required)) {
    const values = (value as Record<string, Record<string, unknown>>)[section];
    if (
      !values ||
      fields.some(
        (f) =>
          typeof values[f] !== "number" ||
          !Number.isFinite(values[f]) ||
          (values[f] as number) < 0,
      )
    )
      throw new Error("Pricing data is incomplete. Please reload.");
  }
  if (
    typeof r.checkedAt !== "string" ||
    typeof r.region !== "string" ||
    r.currency !== "USD" ||
    !Array.isArray(r.sources) ||
    r.sources.some(
      (s) =>
        typeof s.name !== "string" ||
        typeof s.url !== "string" ||
        !s.url.startsWith("https://"),
    )
  )
    throw new Error("Pricing metadata is invalid.");
  return r;
}
export function parseProject(value: unknown): Project {
  if (!value || typeof value !== "object")
    throw new Error("Saved stack is invalid.");
  const p = value as Project;
  if (
    p.version !== 1 ||
    typeof p.name !== "string" ||
    p.name.length > ProjectLimits.nameLength ||
    !Array.isArray(p.nodes) ||
    !Array.isArray(p.edges) ||
    p.nodes.length > ProjectLimits.nodes ||
    p.edges.length > ProjectLimits.edges ||
    !p.workload
  )
    throw new Error("Saved stack is invalid.");
  const kinds: Kind[] = ["users", ...serviceIds];
  const seen = new Set<string>();
  const nodes = p.nodes.map((n) => {
    if (
      !n ||
      !n.data ||
      !kinds.includes(n.data.kind) ||
      typeof n.id !== "string" ||
      !/^[a-zA-Z0-9:_-]{1,100}$/.test(n.id) ||
      (n.data.kind === "users" && n.id !== "users") ||
      (n.id === "users" && n.data.kind !== "users") ||
      seen.has(n.id) ||
      !n.position ||
      !Number.isFinite(n.position.x) ||
      !Number.isFinite(n.position.y) ||
      Math.abs(n.position.x) > 100000 ||
      Math.abs(n.position.y) > 100000 ||
      !n.data.config
    )
      throw new Error("Saved services are invalid.");
    seen.add(n.id);
    const profile = Object.hasOwn(n.data, "profile")
      ? parseProfile(n.data.kind, n.data.profile)
      : undefined;
    const resources =
      planOf(n.data.kind, profile ?? defaultProfile(n.data.kind))?.resources ??
      defaultHostResources;
    const config = {} as ServiceConfig;
    for (const [key, [min, max]] of Object.entries(configLimits)) {
      const raw = n.data.config[key as keyof ServiceConfig];
      const val =
        raw === undefined
          ? key === "scanGB"
            ? defaultConfig.scanGB
            : Object.hasOwn(defaultAIConfig, key)
              ? defaultAIConfig[key as keyof typeof defaultAIConfig]
              : key === "llmTrafficPercent"
                ? defaultConfig.llmTrafficPercent
                : key === "vcpu" || key === "ramGB"
                  ? resources[key]
                  : undefined
          : raw;
      if (
        typeof val !== "number" ||
        !Number.isFinite(val) ||
        val < min ||
        val > max ||
        (["nodeCount", "vcpu"].includes(key) && !Number.isInteger(val))
      )
        throw new Error("Saved service settings are invalid.");
      config[key as keyof ServiceConfig] = val;
    }
    // Older PostgreSQL drafts carried an unused cluster node count; their bill always represented one host.
    if (n.data.kind === "postgres" && !n.data.profile) config.nodeCount = 1;
    const allocation = n.data.allocation;
    if (allocation !== undefined && (!allocation || typeof allocation !== "object" || Array.isArray(allocation) ||
      Object.entries(allocation).some(([key, label]) => !allocationKeys.some(k => k === key) ||
        typeof label !== "string" || label.length > 60 || label.trim() !== label)))
      throw Error("Invalid cost allocation.");
    if (n.data.dragLocked !== undefined && typeof n.data.dragLocked !== "boolean")
      throw Error("Invalid drag lock.");
    const group = n.data.group;
    if (group !== undefined && (!Number.isSafeInteger(group) || group < 1))
      throw Error("Invalid selection group.");
    return {
      ...makeNode(n.data.kind, { x: n.position.x, y: n.position.y }, n.id),
      data: {
        kind: n.data.kind,
        config,
        ...(profile ? { profile } : {}),
        ...(group ? { group } : {}),
        ...(n.data.dragLocked ? { dragLocked: true } : {}),
        ...(allocation ? { allocation: { ...allocation } } : {}),
        ...(n.data.containers !== undefined ? { containers: parseContainers(n.data.containers) } : {}),
        ...(Object.hasOwn(n.data, "database")
          ? { database: parseDatabase(n.data.database) }
          : {}),
      },
    };
  });
  if (!seen.has("users")) throw new Error("The audience service is missing.");
  for (const node of nodes) {
    const d = node.data.database;
    if (!d) continue;
    const primary = nodes.find((n) => n.id === d.primaryId);
    if (
      !databaseEngine(node) ||
      node.data.config.nodeCount !== 1 ||
      (d.role === "writer"
        ? d.primaryId !== ""
        : !primary ||
          primary.id === node.id ||
          primary.data.database?.role !== "writer" ||
          databaseEngine(primary) !== databaseEngine(node))
    )
      throw Error("Saved database topology is invalid.");
    if (
      d.role === "standby" &&
      services[node.data.kind].management !== "self-hosted"
    )
      throw Error("Managed HA must use a provider HA plan.");
    if (
      d.role === "read-replica" &&
      ["azurepg", "azuremysql", "cloudsql"].includes(node.data.kind) &&
      planOf(node.data.kind, profileOf(node)).haIncluded
    )
      throw Error(
        "This planner models managed read replicas as single instances, not HA bundles.",
      );
    if (
      d.role !== "writer" &&
      services[node.data.kind].management === "managed" &&
      primary?.data.kind !== node.data.kind
    )
      throw Error(
        "Managed replicas must use the same database service as their primary.",
      );
    if (
      d.role === "standby" &&
      nodes.filter(
        (n) =>
          n.data.database?.role === "standby" &&
          n.data.database.primaryId === d.primaryId,
      ).length > 1
    )
      throw Error("Saved database has duplicate standbys.");
    if (
      d.role === "writer" &&
      nodes.filter(
        (n) =>
          n.data.database?.primaryId === node.id &&
          n.data.database.role === "read-replica",
      ).length > readReplicaLimit(node)
    )
      throw Error("Saved database exceeds the direct read-replica limit.");
  }
  const workload = { freeTier: p.workload.freeTier } as Workload;
  if (typeof workload.freeTier !== "boolean")
    throw new Error("Saved usage is invalid.");
  for (const [key, [min, max]] of Object.entries(limits)) {
    const raw = p.workload[key as keyof typeof limits];
    const val =
      raw === undefined &&
      (["subscriptionPrice", "directCosts", "transactions", "customers", "monthlyBudget"].includes(key) || Object.hasOwn(defaultLLMWorkload, key))
        ? defaultWorkload[key as keyof typeof limits]
        : raw;
    if (
      typeof val !== "number" ||
      !Number.isFinite(val) ||
      val < min ||
      val > max
    )
      throw new Error("Saved usage is out of range.");
    workload[key as keyof typeof limits] = val;
  }
  if (workload.cacheReadPercent + workload.cacheWritePercent > 100)
    throw Error("Cached read and write input shares cannot exceed 100%.");
  const edgeIds = new Set<string>();
  const edges = p.edges.map((e) => {
    if (
      !e ||
      !seen.has(e.source) ||
      !seen.has(e.target) ||
      e.source === e.target ||
      edgeIds.has(`${e.source}-${e.target}`) ||
      e.target === "users"
    )
      throw new Error("Saved connections are invalid.");
    edgeIds.add(`${e.source}-${e.target}`);
    return {
      id: `${e.source}-${e.target}`,
      source: e.source,
      target: e.target,
      type: "smoothstep",
      ...(e.data && Object.hasOwn(e.data, "route")
        ? { data: { route: parseRoute(e.data.route, seen, nodes) } }
        : {}),
    };
  });
  const budgets = p.environmentBudgets;
  if (budgets !== undefined && (!budgets || typeof budgets !== "object" || Array.isArray(budgets) ||
      Object.keys(budgets).length > ProjectLimits.nodes || Object.entries(budgets).some(([key, value]) =>
        !key || key.length > 60 || key.trim() !== key || !Number.isFinite(value) || value < 0 || value > limits.monthlyBudget[1])))
    throw Error("Invalid environment budget.");
  return { version: 1, name: p.name, nodes, edges, workload, ...(budgets ? { environmentBudgets: { ...budgets } } : {}) };
}

function parseDatabase(value: unknown): DatabaseTopology {
  if (!value || typeof value !== "object")
    throw Error("Saved database topology is invalid.");
  const d = value as DatabaseTopology;
  if (
    !["writer", "read-replica", "standby"].includes(d.role) ||
    typeof d.primaryId !== "string" ||
    d.primaryId.length > 100
  )
    throw Error("Saved database topology is invalid.");
  return { role: d.role, primaryId: d.primaryId };
}
export function parseProfile(kind: Kind, value: unknown): ServiceProfile {
  if (!value || typeof value !== "object")
    throw new Error("Saved service plan is invalid.");
  const p = value as ServiceProfile;
  const base = defaultProfile(kind);
  if (
    !providers.includes(p.provider) ||
    (services[kind].movable &&
      !(hostingProviders as readonly string[]).includes(p.provider)) ||
    (!services[kind].movable && p.provider !== base.provider) ||
    !services[kind].plans.some((plan) => plan.id === p.plan) ||
    typeof p.viewerDelivery !== "boolean" ||
    !p.rates ||
    typeof p.rates !== "object" ||
    Array.isArray(p.rates)
  )
    throw new Error("Saved service plan is invalid.");
  const result = {
    ...base,
    provider: p.provider,
    plan: p.plan,
    viewerDelivery: p.viewerDelivery,
    rates: {},
  } as ServiceProfile;
  if (p.aiTask !== undefined) {
    if (!["chat", "coding", "document", "vision", "image"].includes(p.aiTask))
      throw Error("Saved AI task is invalid.");
    const plan = planOf(kind, result);
    if (
      services[kind].billing !== "llm" ||
      (p.aiTask === "image" && plan.rates.imageOutputToken === undefined) ||
      (plan.rates.imageOutputToken !== undefined && p.aiTask !== "image") ||
      (p.aiTask === "vision" && !plan.llm?.vision)
    )
      throw Error("Saved model does not support this AI task.");
    result.aiTask = p.aiTask;
  }
  if (p.standbyZone !== undefined) {
    if (typeof p.standbyZone !== "string" || p.standbyZone.length > 100)
      throw Error("Saved standby zone is invalid.");
    result.standbyZone = p.standbyZone;
  }
  for (const key of ["label", "region", "zone", "network"] as const) {
    if (
      typeof p[key] !== "string" ||
      p[key].length > 100 ||
      ((key === "label" || key === "region" || key === "zone") &&
        !p[key].trim())
    )
      throw new Error("Saved deployment settings are invalid.");
    result[key] = p[key];
  }
  for (const key of Object.keys(p.rates)) {
    if (!Object.hasOwn(rateLabels, key)) throw new Error("Unknown saved rate.");
    const rate = p.rates[key as keyof typeof rateLabels];
    if (
      typeof rate !== "number" ||
      !Number.isFinite(rate) ||
      rate < 0 ||
      rate > 1e9
    )
      throw new Error("Saved pricing override is invalid.");
    result.rates[key as keyof typeof rateLabels] = rate;
  }
  return result;
}
