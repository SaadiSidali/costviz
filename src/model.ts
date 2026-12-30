import type { Edge, Node } from "@xyflow/react";

export const serviceIds = [
  "s3",
  "r2",
  "cloudfront",
  "lambda",
  "workers",
  "postgres",
  "eks",
] as const;
export type ServiceId = (typeof serviceIds)[number];
export type Kind = ServiceId | "users";
export type ServiceConfig = {
  memoryMB: number;
  durationMs: number;
  cpuMs: number;
  hourlyRate: number;
  diskGB: number;
  diskRate: number;
  nodeCount: number;
  nodeHourly: number;
};
export type StackNode = Node<
  { kind: Kind; config: ServiceConfig; cost?: number; detail?: string },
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
  freeTier: boolean;
};
export type Project = {
  version: 1;
  name: string;
  nodes: StackNode[];
  edges: Edge[];
  workload: Workload;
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
export const services: Record<
  Kind,
  {
    name: string;
    short: string;
    provider: string;
    category: string;
    color: string;
    tint: string;
    icon?: string;
  }
> = {
  users: {
    name: "Your users",
    short: "Users",
    provider: "Audience",
    category: "Traffic",
    color: "#6256db",
    tint: "#eeebff",
  },
  s3: {
    icon: "s3.svg",
    name: "Amazon S3",
    short: "S3",
    provider: "AWS",
    category: "Storage",
    color: "#bd7735",
    tint: "#fff3e5",
  },
  r2: {
    icon: "r2.svg",
    name: "Cloudflare R2",
    short: "R2",
    provider: "Cloudflare",
    category: "Storage",
    color: "#c47826",
    tint: "#fff3df",
  },
  cloudfront: {
    icon: "cloudfront.svg",
    name: "CloudFront",
    short: "CloudFront",
    provider: "AWS",
    category: "Networking",
    color: "#9360c4",
    tint: "#f3eaff",
  },
  lambda: {
    icon: "lambda.svg",
    name: "AWS Lambda",
    short: "Lambda",
    provider: "AWS",
    category: "Compute",
    color: "#d2822e",
    tint: "#fff1df",
  },
  workers: {
    icon: "workers.svg",
    name: "Cloudflare Workers",
    short: "Workers",
    provider: "Cloudflare",
    category: "Compute",
    color: "#d27339",
    tint: "#fff0e6",
  },
  postgres: {
    icon: "postgres.svg",
    name: "PostgreSQL",
    short: "PostgreSQL",
    provider: "Custom host",
    category: "Database",
    color: "#427ca4",
    tint: "#eaf3fa",
  },
  eks: {
    icon: "kubernetes.svg",
    name: "Kubernetes",
    short: "Kubernetes",
    provider: "AWS EKS",
    category: "Compute",
    color: "#4979d4",
    tint: "#edf2ff",
  },
};
export const limits = {
  users: [0, 1000000, 1000],
  downloads: [0, 100, 1],
  fileMB: [0.1, 100, 0.1],
  storageGB: [0, 10000, 10],
  requests: [0, 1000, 10],
  uploads: [0, 10000000, 10000],
  cacheHit: [0, 100, 1],
  uncertainty: [0, 50, 5],
} as const;
export const configLimits: Record<
  keyof ServiceConfig,
  [number, number, number]
> = {
  memoryMB: [128, 10240, 128],
  durationMs: [1, 900000, 1],
  cpuMs: [1, 300000, 1],
  hourlyRate: [0, 100, 0.001],
  diskGB: [0, 100000, 1],
  diskRate: [0, 10, 0.001],
  nodeCount: [1, 100, 1],
  nodeHourly: [0, 100, 0.0001],
};
export const defaultWorkload: Workload = {
  users: 50000,
  downloads: 10,
  fileMB: 5,
  storageGB: 500,
  requests: 100,
  uploads: 50000,
  cacheHit: 85,
  uncertainty: 20,
  freeTier: true,
};
export const defaultConfig: ServiceConfig = {
  memoryMB: 512,
  durationMs: 200,
  cpuMs: 10,
  hourlyRate: 0.025,
  diskGB: 20,
  diskRate: 0.115,
  nodeCount: 3,
  nodeHourly: 0.0416,
};
export function makeNode(
  kind: Kind,
  position: { x: number; y: number },
): StackNode {
  return {
    id: kind,
    type: "service",
    position,
    deletable: kind !== "users",
    data: { kind, config: { ...defaultConfig } },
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
  id: Kind;
  total: number;
  storage: number;
  requests: number;
  compute: number;
  bandwidth: number;
  detail: string;
};
export type Estimate = {
  items: CostItem[];
  total: number;
  egressGB: number;
  downloads: number;
  apiRequests: number;
  ingressGB: number;
  cached: boolean;
};
const over = (value: number, included: number) => Math.max(0, value - included);
export function tieredCost(gb: number, tiers: [number, number][]): number {
  let remaining = Math.max(0, gb);
  let cost = 0;
  for (const [capacity, rate] of tiers) {
    const used = Math.min(remaining, capacity);
    cost += used * rate;
    remaining -= used;
    if (remaining <= 0) break;
  }
  return cost;
}
export function estimate(project: Project, rates: Rates, factor = 1): Estimate {
  const { workload: w, nodes, edges } = project;
  const downloads = w.users * w.downloads * factor;
  const egressGB = (downloads * w.fileMB) / 1024;
  const apiRequests = w.users * w.requests * factor;
  const storageNodes = nodes.filter(
    (n) => n.data.kind === "s3" || n.data.kind === "r2",
  );
  const share = storageNodes.length ? 1 / storageNodes.length : 0;
  const hasS3 = nodes.some((n) => n.data.kind === "s3");
  const cached =
    hasS3 &&
    nodes.some((n) => n.id === "cloudfront") &&
    edges.some((e) => e.source === "cloudfront" && e.target === "s3");
  const s3Reads = downloads * share * (cached ? 1 - w.cacheHit / 100 : 1);
  const free = (v: number) => (w.freeTier ? v : 0);
  const items: CostItem[] = nodes
    .filter((n) => n.data.kind !== "users")
    .map((n) => {
      const kind = n.data.kind;
      const c = n.data.config;
      let storage = 0,
        requests = 0,
        compute = 0,
        bandwidth = 0,
        detail = "";
      const storedGB = w.storageGB * share;
      const writes = w.uploads * factor * share;
      switch (kind) {
        case "s3":
          // shortcut: first-tier S3 storage pricing up to 10 TB, add storage tiers before raising the workload limit.
          storage = storedGB * rates.s3.storage;
          requests =
            (s3Reads / 1e6) * rates.s3.getPerMillion +
            (writes / 1e6) * rates.s3.putPerMillion;
          bandwidth = cached
            ? 0
            : tieredCost(over(egressGB * share, free(rates.s3.freeEgressGB)), [
                [10240, 0.09],
                [40960, 0.085],
                [102400, 0.07],
                [Infinity, 0.05],
              ]);
          detail = `${number(storedGB)} GB · ${cached ? "CloudFront origin" : "Standard storage"}`;
          break;
        case "r2":
          storage =
            Math.ceil(over(storedGB, free(rates.r2.freeStorageGB))) *
            rates.r2.storage;
          requests =
            Math.ceil(over(downloads * share, free(rates.r2.freeReads)) / 1e6) *
              rates.r2.readPerMillion +
            Math.ceil(over(writes, free(rates.r2.freeWrites)) / 1e6) *
              rates.r2.writePerMillion;
          detail = `${number(storedGB)} GB · zero egress fees`;
          break;
        case "cloudfront":
          if (cached) {
            bandwidth = tieredCost(egressGB * share, [
              [free(rates.cloudfront.freeEgressGB), 0],
              [w.freeTier ? 9216 : 10240, 0.085],
              [40960, 0.08],
              [102400, 0.06],
              [358400, 0.04],
              [536576, 0.03],
              [4194304, 0.025],
              [Infinity, 0.02],
            ]);
            requests =
              (over(downloads * share, free(rates.cloudfront.freeRequests)) /
                1e6) *
              rates.cloudfront.httpsPerMillion;
          }
          detail = cached
            ? `${w.cacheHit}% cache hit · US delivery`
            : "Connect CloudFront → S3 to route traffic";
          break;
        case "lambda":
          requests =
            (over(apiRequests, free(rates.lambda.freeRequests)) / 1e6) *
            rates.lambda.requestPerMillion;
          compute =
            over(
              (((apiRequests * c.memoryMB) / 1024) * c.durationMs) / 1000,
              free(rates.lambda.freeGBSeconds),
            ) * rates.lambda.gbSecond;
          detail = `${c.memoryMB} MB · ${c.durationMs} ms · x86`;
          break;
        case "workers":
          requests =
            (over(apiRequests, rates.workers.includedRequests) / 1e6) *
            rates.workers.requestPerMillion;
          compute =
            rates.workers.monthly +
            (over(apiRequests * c.cpuMs, rates.workers.includedCpuMs) / 1e6) *
              rates.workers.cpuMsPerMillion;
          detail = `Paid plan · ${c.cpuMs} ms CPU / request`;
          break;
        case "postgres":
          compute = c.hourlyRate * 730;
          storage = c.diskGB * c.diskRate;
          detail = `Custom host · ${c.diskGB} GB · 730 hours`;
          break;
        case "eks":
          compute =
            730 * (rates.eks.controlPlaneHourly + c.nodeCount * c.nodeHourly);
          storage = c.nodeCount * c.diskGB * c.diskRate;
          detail = `${c.nodeCount} worker nodes · standard support`;
          break;
      }
      return {
        id: kind,
        storage,
        requests,
        compute,
        bandwidth,
        total: storage + requests + compute + bandwidth,
        detail,
      };
    });
  return {
    items,
    total: items.reduce((s, i) => s + i.total, 0),
    egressGB,
    downloads,
    apiRequests,
    ingressGB: (w.uploads * factor * w.fileMB) / 1024,
    cached,
  };
}
export function estimateRange(project: Project, rates: Rates) {
  return {
    low: estimate(project, rates, 1 - project.workload.uncertainty / 100).total,
    high: estimate(project, rates, 1 + project.workload.uncertainty / 100)
      .total,
  };
}
export type DeliveryPreset = "s3-cdn" | "s3-direct" | "r2";
export function makeDeliveryProject(preset: DeliveryPreset): Project {
  const project = makeProject("blank");
  project.name =
    preset === "s3-cdn"
      ? "S3 + CloudFront"
      : preset === "s3-direct"
        ? "Direct S3"
        : "Cloudflare R2";
  project.nodes.push(
    makeNode(preset === "r2" ? "r2" : "s3", { x: 580, y: 155 }),
  );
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
      id: `users-${preset === "r2" ? "r2" : "s3"}`,
      source: "users",
      target: preset === "r2" ? "r2" : "s3",
      type: "smoothstep",
    });
  }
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
export type SavedComparison = { id: string; project: Project };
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
    return { id: item.id, project: parseProject(item.project) };
  });
}
export const money = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
export const number = (value: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
export const compact = (value: number) =>
  new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
export const dataSize = (gb: number) =>
  gb >= 1024 ? `${number(gb / 1024)} TB` : `${number(gb)} GB`;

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
    p.name.length > 80 ||
    !Array.isArray(p.nodes) ||
    !Array.isArray(p.edges) ||
    p.nodes.length > 8 ||
    p.edges.length > 64 ||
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
      n.id !== n.data.kind ||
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
    const config = {} as ServiceConfig;
    for (const [key, [min, max]] of Object.entries(configLimits)) {
      const val = n.data.config[key as keyof ServiceConfig];
      if (
        typeof val !== "number" ||
        !Number.isFinite(val) ||
        val < min ||
        val > max ||
        (key === "nodeCount" && !Number.isInteger(val))
      )
        throw new Error("Saved service settings are invalid.");
      config[key as keyof ServiceConfig] = val;
    }
    return {
      ...makeNode(n.data.kind, { x: n.position.x, y: n.position.y }),
      data: { kind: n.data.kind, config },
    };
  });
  if (!seen.has("users")) throw new Error("The audience service is missing.");
  const workload = { freeTier: p.workload.freeTier } as Workload;
  if (typeof workload.freeTier !== "boolean")
    throw new Error("Saved usage is invalid.");
  for (const [key, [min, max]] of Object.entries(limits)) {
    const val = p.workload[key as keyof typeof limits];
    if (
      typeof val !== "number" ||
      !Number.isFinite(val) ||
      val < min ||
      val > max
    )
      throw new Error("Saved usage is out of range.");
    workload[key as keyof typeof limits] = val;
  }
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
    };
  });
  return { version: 1, name: p.name, nodes, edges, workload };
}
