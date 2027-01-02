import { profileOf } from "../../config/catalog";
import { canonicalZone } from "../locations";
import type { Project } from "../../models/model";

export function parseTrafficCsv(text: string) {
  const [header, ...rows] = text.trim().split(/\r?\n/);
  if (header.trim().toLowerCase() !== "hour,rps" || !rows.length || rows.length > 168)
    throw Error("Expected hour,rps and 1–168 hourly readings.");
  return rows.map((row, i) => {
    const match = /^(\d+),(\d+(?:\.\d+)?)$/.exec(row.trim());
    if (!match || Number(match[1]) !== i || Number(match[2]) > 1e9)
      throw Error("Check CSV line " + (i + 2) + ". Expected hour " + i + " and 0–1 billion requests/s.");
    return Number(match[2]);
  });
}

export function trafficAt(base: number, pattern: string, hour: number, doublingHours = 24, ceiling = 1e9) {
  const time = hour % 24;
  const daily = time < 7 ? 0.25 : time < 18 ? 1 : time < 22 ? 1.5 : 0.5;
  switch (pattern) {
    case "daily": return base * daily;
    case "weekly": return base * daily * (hour >= 120 ? 0.5 : 1);
    case "launch": return base * (hour === 12 ? 5 : 1);
    case "viral": return Math.min(ceiling, base * 2 ** (hour / doublingHours));
    case "growth": return base * (1 + hour / 167);
    default: return base;
  }
}

export function scheduledRate(rate: number, hour: number, start: number, duration: number) {
  return (hour + 24 - start) % 24 < duration ? rate : 0;
}

export function outageGroups(nodes: Project["nodes"]) {
  const groups = new Map<string, { label: string; ids: string[] }>();
  for (const node of nodes) {
    if (node.id === "users") continue;
    const profile = profileOf(node);
    const zone = canonicalZone(profile);
    const region = [profile.provider, profile.region];
    const levels = [region];
    if (zone && zone !== "provider-managed") levels.push([...region, zone]);
    for (const parts of levels) {
      const key = JSON.stringify(parts);
      if (!groups.has(key)) groups.set(key, { label: parts.join(" · "), ids: [] });
      groups.get(key)!.ids.push(node.id);
    }
  }
  return groups;
}

export function criticalPaths(project: Project) {
  const outgoing = new Map<string, string[]>();
  for (const { source, target } of project.edges) {
    if (!outgoing.has(source)) outgoing.set(source, []);
    outgoing.get(source)!.push(target);
  }
  function reachable(exclude?: string) {
    const seen = new Set(["users"]);
    for (const source of seen)
      for (const target of outgoing.get(source) ?? [])
        if (target !== exclude) seen.add(target);
    return seen;
  }
  const baseline = reachable();
  const failures = new Map<string, string[]>();
  for (const id of baseline) {
    if (id === "users" || !outgoing.has(id)) continue;
    const remaining = reachable(id);
    const lost = [...baseline].filter((n) => n !== id && !remaining.has(n));
    if (lost.length) failures.set(id, lost);
  }
  return failures;
}

export type Benchmark = {
  replicaRate?: number; hourlyBudget?: number;
  maxReplicas?: number; target?: number; startupSeconds?: number;
  variation?: number; conservative?: boolean;
  qps?: number; queries?: number; perUser?: number;
  cores?: number; cpuMs?: number; memoryMiB?: number; requestMiB?: number;
  transit?: number;
  diskGB?: number; usedGB?: number; growthGB?: number;
  queueSize?: number;
  timeoutPercent?: number; retries?: number;
  hitRate?: number; capacity?: number; latency?: number; concurrency?: number;
  mbps?: number; kb?: number; iops?: number; operations?: number;
};

export function capacityRange({ variation = 0, capacity = 0, latency = 0, concurrency = 0,
  qps = 0, queries = 0, cores = 0, cpuMs = 0, memoryMiB = 0, requestMiB = 0,
  mbps = 0, kb = 0, iops = 0, operations = 0 }: Benchmark) {
  const cpu = cores && cpuMs ? cores * 1000 / cpuMs : 0;
  const memory = requestMiB && latency ? memoryMiB * 1000 / (requestMiB * latency) : 0;
  const pool = latency && concurrency ? concurrency * 1000 / latency : 0;
  const bandwidth = mbps && kb ? mbps * 1000 / (8 * kb) : 0;
  const disk = iops && operations ? iops / operations : 0;
  const database = queries ? qps / queries : 0;
  const limits = [capacity, pool, bandwidth, disk, cpu, memory, database].filter(value => value > 0);
  const nominal = limits.length ? Math.min(...limits) : 0;
  const delta = nominal * variation / 100;
  return { nominal, low: nominal - delta, high: nominal + delta };
}

export function throughput(bench: Benchmark) {
  const range = capacityRange(bench);
  return bench.conservative ? range.low : range.nominal;
}

function attemptMultiplier(bench: Benchmark) {
  const failure = (bench.timeoutPercent ?? 0) / 100;
  let multiplier = 1;
  for (let i = 0; i < (bench.retries ?? 0); i++) multiplier = 1 + failure * multiplier;
  return multiplier;
}

export function userCapacity(bench: Benchmark, capacity = throughput(bench)) {
  return capacity && bench.perUser ? Math.floor(capacity / (bench.perUser * attemptMultiplier(bench))) : null;
}

export function retryLoad(incoming: number, bench: Benchmark, warm = 1) {
  const attempts = incoming * attemptMultiplier(bench);
  const perReplica = throughput(bench);
  const desired = perReplica ? Math.ceil(attempts / (perReplica * ((bench.target ?? 80) / 100))) : 1;
  const replicas = Math.max(1, Math.min(bench.maxReplicas ?? 1, desired));
  const starting = Math.max(0, replicas - warm);
  const limit = perReplica * (replicas - starting * (bench.startupSeconds ?? 0) / 3600);
  const processed = limit > 0 ? Math.min(attempts, limit) : attempts;
  const served = Math.min(incoming, processed * (1 - (bench.timeoutPercent ?? 0) / 100));
  return { attempts, served, limit, replicas, starting };
}

export function scalingExposure(bench: Benchmark, replicas: number) {
  const rate = bench.replicaRate ?? 0;
  const current = Math.round(rate * replicas * 100) / 100;
  const peak = Math.round(rate * (bench.maxReplicas ?? 1) * 100) / 100;
  const budget = Math.round((bench.hourlyBudget ?? 0) * 100) / 100;
  return { current, peak, warning: !budget ? "" : current > budget ? "Current replicas exceed budget"
    : peak > budget ? "Replica ceiling exceeds budget" : "Within budget at maximum scale" };
}

type Backlog = Map<string, { count: number; reads: number; overflow: number }>;

export function fullAt({ diskGB = 0, usedGB = 0, growthGB = 0 }: Benchmark) {
  if (!diskGB) return Infinity;
  if (usedGB >= diskGB) return 0;
  return growthGB ? Math.ceil((diskGB - usedGB) / growthGB) : Infinity;
}

export function replay(project: Project, incoming: (hour: number) => number, hour: number,
  benchmarks: Record<string, Benchmark>, readPercent: number, offline?: Set<string>, broken?: Set<string>, simulateDisk = false) {
  const outages = (at: number) => {
    if (!simulateDisk) return offline;
    const down = new Set(offline);
    for (const [id, bench] of Object.entries(benchmarks))
      if (fullAt(bench) <= at) down.add(id);
    return down;
  };
  let pending: Backlog | undefined;
  let warm: Map<string, number> | undefined;
  if (Object.values(benchmarks).some(b => b.queueSize || b.startupSeconds)) {
    for (let i = 0; i < hour; i++) {
      const step = simulate(project, incoming(i), benchmarks, outages(i), broken, readPercent, pending, warm);
      pending = step.pending;
      warm = step.replicas;
    }
  }
  return simulate(project, incoming(hour), benchmarks, outages(hour), broken, readPercent, pending, warm);
}

export function outageImpact(healthy: ReturnType<typeof simulate>, current: ReturnType<typeof simulate>,
  benchmarks: Record<string, Benchmark>) {
  return [...healthy.load].flatMap(([id, before]) => {
    if (id === "users") return [];
    const lostPath = !current.load.has(id);
    const redirected = Math.max(0, (current.load.get(id) ?? 0) - before);
    const missing = Math.max(0, healthy.performance.get(id)!.served - (current.performance.get(id)?.served ?? 0));
    if (!lostPath && !redirected && !missing) return [];
    const perUser = benchmarks[id]?.perUser;
    return [{ id, lostPath, redirected, missing, users: missing && perUser ? missing / perUser : null }];
  });
}

export function simulate(project: Project, requests: number, benchmarks: Record<string, Benchmark>,
  offline = new Set<string>(), broken = new Set<string>(), readPercent = 100, previous?: Backlog, warm?: Map<string, number>) {
  const replicas = new Map<string, number>();
  const performance = new Map<string, ReturnType<typeof retryLoad>>();
  const pending: Backlog = new Map();
  const delays = new Map<string, { min: number; max: number }>([["users", { min: 0, max: 0 }]]);
  const outgoing = new Map<string, Project["edges"]>();
  for (const edge of project.edges) {
    if (broken.has(edge.id) || offline.has(edge.target)) continue;
    if (!outgoing.has(edge.source)) outgoing.set(edge.source, []);
    outgoing.get(edge.source)!.push(edge);
  }
  const reads = new Map([["users", requests * readPercent / 100]]);
  const hits = new Map<string, number>();
  const flows = new Map<string, number>();
  const depth = new Map([["users", 0]]);
  const queue = ["users"];
  const load = new Map([["users", requests]]);
  for (const id of queue) {
    const level = depth.get(id)! + 1;
    const targets = (outgoing.get(id) ?? []).filter(e => !depth.has(e.target) || depth.get(e.target) === level);
    const waiting = previous?.get(id);
    if (waiting) {
      load.set(id, load.get(id)! + waiting.count / 3600);
      reads.set(id, reads.get(id)! + waiting.reads / 3600);
    }
    const incoming = load.get(id)!;
    const bench = benchmarks[id] ?? {};
    const stats = retryLoad(incoming, bench, warm?.get(id));
    replicas.set(id, stats.replicas);
    performance.set(id, stats);
    const { attempts, served, limit: capacity } = stats;
    if (bench.queueSize && capacity && attempts > capacity) {
      // Only demand beyond processing capacity waits. Exhausted retries leave the queue.
      const excess = (attempts - capacity) / attempts * incoming * 3600;
      const count = Math.min(bench.queueSize, excess);
      pending.set(id, { count, reads: count * (reads.get(id)! / incoming), overflow: excess - count });
    }
    const servedReads = incoming ? Math.min(served, reads.get(id)! / incoming * served) : 0;
    const cached = servedReads * ((bench.hitRate ?? 0) / 100);
    hits.set(id, cached);
    for (const { target, id: edgeId } of targets) {
      const forwarded = (served - cached) / targets.length;
      flows.set(edgeId, forwarded);
      const path = delays.get(id);
      if (forwarded > 0 && path) {
        const existing = delays.get(target);
        const next = benchmarks[target];
        const added = (next?.latency ?? 0) + (next?.transit ?? 0);
        delays.set(target, {
          min: Math.min(existing?.min ?? Infinity, path.min + added),
          max: Math.max(existing?.max ?? 0, path.max + added),
        });
      }
      reads.set(target, (reads.get(target) ?? 0) + (servedReads - cached) / targets.length);
      if (!depth.has(target)) {
        depth.set(target, level);
        queue.push(target);
      }
      load.set(target, (load.get(target) ?? 0) + forwarded);
    }
  }
  return { load, flows, reads, hits, pending, delays, replicas, performance };
}
