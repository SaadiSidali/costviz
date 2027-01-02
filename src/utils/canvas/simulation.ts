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
  timeoutPercent?: number; retries?: number;
  hitRate?: number; capacity?: number; latency?: number; concurrency?: number;
  mbps?: number; kb?: number; iops?: number; operations?: number;
};

export function throughput({ capacity = 0, latency = 0, concurrency = 0,
  mbps = 0, kb = 0, iops = 0, operations = 0 }: Benchmark) {
  const pool = latency && concurrency ? concurrency * 1000 / latency : 0;
  const bandwidth = mbps && kb ? mbps * 1000 / (8 * kb) : 0;
  const disk = iops && operations ? iops / operations : 0;
  const limits = [capacity, pool, bandwidth, disk].filter(value => value > 0);
  return limits.length ? Math.min(...limits) : 0;
}

export function retryLoad(incoming: number, bench: Benchmark) {
  const failure = (bench.timeoutPercent ?? 0) / 100;
  let multiplier = 1;
  for (let i = 0; i < (bench.retries ?? 0); i++) multiplier = 1 + failure * multiplier;
  const attempts = incoming * multiplier;
  const limit = throughput(bench);
  const processed = limit > 0 ? Math.min(attempts, limit) : attempts;
  const served = Math.min(incoming, processed * (1 - failure));
  return { attempts, served };
}

export function simulate(project: Project, requests: number, benchmarks: Record<string, Benchmark>,
  offline = new Set<string>(), broken = new Set<string>(), readPercent = 100) {
  const reads = new Map([["users", requests * readPercent / 100]]);
  const hits = new Map<string, number>();
  const flows = new Map<string, number>();
  const depth = new Map([["users", 0]]);
  const queue = ["users"];
  const load = new Map([["users", requests]]);
  for (const id of queue) {
    const level = depth.get(id)! + 1;
    const targets = project.edges.filter((e) => e.source === id && !broken.has(e.id) && !offline.has(e.target) &&
      (!depth.has(e.target) || depth.get(e.target) === level));
    const incoming = load.get(id)!;
    const bench = benchmarks[id] ?? {};
    const { served } = retryLoad(incoming, bench);
    const servedReads = incoming ? Math.min(served, reads.get(id)! / incoming * served) : 0;
    const cached = servedReads * ((bench.hitRate ?? 0) / 100);
    hits.set(id, cached);
    for (const { target, id: edgeId } of targets) {
      const forwarded = (served - cached) / targets.length;
      flows.set(edgeId, forwarded);
      reads.set(target, (reads.get(target) ?? 0) + (servedReads - cached) / targets.length);
      if (!depth.has(target)) {
        depth.set(target, level);
        queue.push(target);
      }
      load.set(target, (load.get(target) ?? 0) + forwarded);
    }
  }
  return { load, flows, reads, hits };
}
