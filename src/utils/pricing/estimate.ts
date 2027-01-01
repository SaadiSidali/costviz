import { isBucket } from "../../config/catalog";
import { hoursPerMonth } from "../../config/values";
import { planOf, profileOf, services } from "../../config/catalog";
import { hostSizing, isPlanning, unitRates } from "./billing";
import { networkEstimates } from "./network";
import { databaseEngine, databaseRole, requiredDatabaseDisk } from "../database";
import type { CostItem, Estimate, Project, Rates } from "../../models/model";
import { aiBreakdown } from "../ai/llm";

export function tieredCost(gb: number, tiers: [number, number][]): number {
  let remaining = Math.max(0, gb),
    cost = 0;
  for (const [capacity, rate] of tiers) {
    const used = Math.min(remaining, capacity);
    cost += used * rate;
    remaining -= used;
    if (remaining <= 0) break;
  }
  return cost;
}
const over = (value: number, included = 0) => Math.max(0, value - included);
export function estimate(project: Project, rates: Rates, factor = 1, monthlyApiRequests?: number): Estimate {
  const { workload: w, nodes, edges } = project;
  const downloads = w.users * w.downloads * factor,
    egressGB = (downloads * w.fileMB) / 1024,
    apiRequests = monthlyApiRequests ?? w.users * w.requests * factor;
  const buckets = nodes.filter(
    (n) =>
      isBucket(n.data.kind),
  );
  const viewers = buckets.filter((n) => profileOf(n).viewerDelivery);
  const share = buckets.length ? 1 / buckets.length : 0;
  const free = (value = 0) => (w.freeTier ? value : 0);
  const allowanceRemaining = new Map<string, number>();
  const roundedUsage = new Map<string, number>();
  const subscriptions = new Map<string, number>();
  const workersBase = Math.max(0, ...nodes.filter((n) => n.data.kind === "workers").map((n) => unitRates(n, rates).monthly ?? 0));
  // Account allowances are shared by repeated products within a provider; separate comparisons each get their own allowance.
  const allowances = (
    kind: string,
    provider: string,
    amount = 0,
    usage = 0,
    paid = false,
  ) => {
    const key = `${kind}:${provider}`;
    if (!amount) return 0;
    const remaining =
      allowanceRemaining.get(key) ?? (paid ? amount : free(amount));
    const used = Math.min(remaining, usage);
    allowanceRemaining.set(key, remaining - used);
    return used;
  };
  const tierUsage = new Map<string, number>();
  const volumeCost = (key: string, gb: number, tiers: [number, number][]) => {
    const previous = tierUsage.get(key) ?? 0;
    tierUsage.set(key, previous + gb);
    return tieredCost(previous + gb, tiers) - tieredCost(previous, tiers);
  };
  const rounded = (key: string, usage: number) => {
    const previous = roundedUsage.get(key) ?? 0;
    roundedUsage.set(key, previous + usage);
    return Math.ceil(previous + usage) - Math.ceil(previous);
  };
  const cachedBucket = (id: string) =>
    edges.some(
      (e) =>
        e.target === id &&
        nodes.some((n) => n.id === e.source && n.data.kind === "cloudfront"),
    );
  const cached = buckets.some(
    (n) =>
      n.data.kind === "s3" && cachedBucket(n.id) && profileOf(n).viewerDelivery,
  );
  const items: CostItem[] = nodes
    .filter((n) => n.data.kind !== "users")
    .map((n) => {
      const kind = n.data.kind,
        s = services[kind],
        c = n.data.config,
        p = profileOf(n),
        plan = planOf(kind, p);
      const r = unitRates(n, rates, w.inputTokens);
      const storedGB = w.storageGB * share,
        writes = w.uploads * factor * share;
      const deliveryShare =
        p.viewerDelivery && viewers.length ? 1 / viewers.length : 0;
      const reads = downloads * deliveryShare;
      let storage = 0,
        requests = 0,
        compute = r.monthly ?? 0,
        ai = 0,
        bandwidth = 0;
      const legacy = plan.legacy && p.rates.egress === undefined;
      let missingOrigin = false;
      switch (s.billing) {
        case "cfqueues": {
          const base = Math.max(0, (r.monthly ?? 0) - workersBase);
          compute = Math.max(0, base - (subscriptions.get("cfqueues-base") ?? 0));
          subscriptions.set("cfqueues-base", Math.max(base, subscriptions.get("cfqueues-base") ?? 0));
          requests = over(apiRequests, allowances("cfqueues-operations", p.provider, r.freeRequests, apiRequests, true)) / 1e6 * (r.request ?? 0);
          break;
        }
        case "llm": {
          ai = aiBreakdown(n, w, rates, factor).total;
          break;
        }
        case "seats":
          ai = c.nodeCount * (r.monthly ?? 0);
          compute = 0;
          break;
        case "s3": {
          const cdn = cachedBucket(n.id) && p.viewerDelivery;
          storage = storedGB * (r.storage ?? 0);
          requests =
            ((reads * (cdn ? 1 - w.cacheHit / 100 : 1)) / 1e6) * (r.read ?? 0) +
            (writes / 1e6) * (r.write ?? 0);
          const gb = over(
            egressGB * deliveryShare,
            allowances(
              "s3-egress",
              p.provider,
              r.freeEgress,
              cdn ? 0 : egressGB * deliveryShare,
            ),
          );
          bandwidth = cdn
            ? 0
            : legacy
              ? volumeCost("s3:" + p.provider, gb, [
                  [10240, 0.09],
                  [40960, 0.085],
                  [102400, 0.07],
                  [Infinity, 0.05],
                ])
              : gb * (r.egress ?? 0);
          break;
        }
        case "r2": {
          storage =
            rounded(
              `r2-storage:${p.provider}:${p.plan}:${r.storage}`,
              over(
                storedGB,
                allowances("r2-storage", p.provider, r.freeStorage, storedGB),
              ),
            ) * (r.storage ?? 0);
          requests =
            rounded(
              `r2-read:${p.provider}:${p.plan}:${r.read}`,
              over(
                reads,
                allowances("r2-read", p.provider, r.freeReads, reads),
              ) / 1e6,
            ) *
              (r.read ?? 0) +
            rounded(
              `r2-write:${p.provider}:${p.plan}:${r.write}`,
              over(
                writes,
                allowances("r2-write", p.provider, r.freeWrites, writes),
              ) / 1e6,
            ) *
              (r.write ?? 0);
          bandwidth =
            ((reads * w.fileMB) / 1024) *
            ((r.egress ?? 0) + (r.processing ?? 0));
          break;
        }
        case "cdn": {
          // Multiple CDNs sharing an origin share that origin's viewer traffic.
          const origins = buckets.filter(
            (b) =>
              b.data.kind === "s3" &&
              profileOf(b).viewerDelivery &&
              edges.some((e) => e.source === n.id && e.target === b.id),
          );
          missingOrigin = origins.length === 0;
          const portion = origins.reduce(
            (sum, b) =>
              sum +
              1 /
                Math.max(1, viewers.length) /
                edges.filter(
                  (e) =>
                    e.target === b.id &&
                    nodes.some(
                      (x) => x.id === e.source && x.data.kind === "cloudfront",
                    ),
                ).length,
            0,
          );
          const includedGB = allowances(
            "cdn-egress",
            p.provider,
            r.freeEgress,
            egressGB * portion,
          );
          bandwidth = legacy
            ? volumeCost("cdn:" + p.provider, over(egressGB * portion, includedGB), [
                [over(10240, free(r.freeEgress)), 0.085],
                [40960, 0.08],
                [102400, 0.06],
                [358400, 0.04],
                [536576, 0.03],
                [4194304, 0.025],
                [Infinity, 0.02],
              ])
            : over(egressGB * portion, includedGB) * (r.egress ?? 0);
          requests =
            (over(
              downloads * portion,
              allowances(
                "cdn-request",
                p.provider,
                r.freeRequests,
                downloads * portion,
              ),
            ) /
              1e6) *
            (r.request ?? 0);
          break;
        }
        case "lambda":
        case "serverless":
          requests =
            (over(
              apiRequests,
              allowances(
                kind + "-requests",
                p.provider,
                r.freeRequests,
                apiRequests,
              ),
            ) /
              1e6) *
            (r.request ?? 0);
          compute +=
            over(
              (((apiRequests * c.memoryMB) / 1024) * c.durationMs) / 1000,
              allowances(
                kind + "-compute",
                p.provider,
                r.freeGBSeconds,
                (((apiRequests * c.memoryMB) / 1024) * c.durationMs) / 1000,
              ),
            ) *
              (r.gbSecond ?? 0) +
            ((apiRequests * c.cpuMs) / 1000) * (r.cpuSecond ?? 0);
          break;
        case "workers":
          compute = Math.max(
            0,
            (r.monthly ?? 0) - (subscriptions.get(p.plan) ?? 0),
          );
          subscriptions.set(
            p.plan,
            Math.max(r.monthly ?? 0, subscriptions.get(p.plan) ?? 0),
          );
          requests =
            (over(
              apiRequests,
              allowances(
                "workers-requests",
                p.provider,
                r.freeRequests,
                apiRequests,
                true,
              ),
            ) /
              1e6) *
            (r.request ?? 0);
          compute +=
            (over(
              apiRequests * c.cpuMs,
              allowances(
                "workers-cpu",
                p.provider,
                r.freeCpuMs,
                apiRequests * c.cpuMs,
                true,
              ),
            ) /
              1000) *
            (r.cpuSecond ?? 0);
          break;
        case "cluster":
          compute += hoursPerMonth * ((r.control ?? 0) + c.nodeCount * (r.worker ?? 0));
          storage = c.nodeCount * c.diskGB * (r.storage ?? 0);
          break;
        case "host":
          compute =
            c.nodeCount *
            hostSizing(n).multiplier *
            ((r.monthly ?? 0) + hoursPerMonth * (r.hourly ?? 0));
          storage =
            c.nodeCount *
            Math.max(c.diskGB, requiredDatabaseDisk(n, nodes)) *
            (r.storage ?? 0);
          break;
        case "object": {
          const isBucket = s.category === "Storage";
          const count = isBucket ? reads : downloads;
          if (isBucket) {
            const key = `bucket:${kind}:${p.provider}`;
            compute = Math.max(
              0,
              (r.monthly ?? 0) - (subscriptions.get(key) ?? 0),
            );
            subscriptions.set(
              key,
              Math.max(r.monthly ?? 0, subscriptions.get(key) ?? 0),
            );
          }
          storage = isBucket
            ? over(
                storedGB,
                allowances(
                  `${kind}-storage`,
                  p.provider,
                  r.freeStorage,
                  storedGB,
                  true,
                ),
              ) * (r.storage ?? 0)
            : 0;
          requests =
            (count / 1e6) * ((r.read ?? 0) + (r.request ?? 0)) +
            ((isBucket ? writes : 0) / 1e6) * (r.write ?? 0);
          const delivery = (count * w.fileMB) / 1024;
          bandwidth =
            over(
              delivery,
              allowances(
                `${kind}-delivery`,
                p.provider,
                r.freeEgress,
                delivery,
                true,
              ),
            ) *
              (r.egress ?? 0) +
            delivery * (r.processing ?? 0);
          break;
        }
        case "requests":
          storage = c.diskGB * (r.storage ?? 0);
          requests =
            (over(
              apiRequests,
              allowances(
                kind + "-requests",
                p.provider,
                r.freeRequests,
                apiRequests,
              ),
            ) /
              1e6) *
              ((r.request ?? 0) + (r.read ?? 0)) +
            ((w.uploads * factor) / 1e6) * (r.write ?? 0);
          break;
        case "warehouse":
          storage = c.nodeCount * c.diskGB * (r.storage ?? 0);
          requests = ((c.scanGB * factor) / 1024) * (r.scanPerTB ?? 0);
          compute += hoursPerMonth * c.nodeCount * (r.hourly ?? 0);
          break;
        case "network":
          compute = c.nodeCount * ((r.monthly ?? 0) + hoursPerMonth * (r.hourly ?? 0));
          break;
        case "vpc":
          break;
      }
      const detail = `${p.label} · ${plan.name}${databaseEngine(n) ? ` · ${databaseRole(n)}` : ""}${s.billing === "host" ? ` · ${c.vcpu} vCPU / ${c.ramGB} GB RAM${hostSizing(n).multiplier > 1 ? " · custom sizing" : ""}` : ""} · ${isPlanning(n) ? "planning estimate" : "reference rates"}`;
      return {
        id: n.id,
        kind,
        storage,
        requests,
        compute,
        ai,
        bandwidth,
        total: storage + requests + compute + bandwidth + ai,
        detail:
          missingOrigin
            ? "Connect CloudFront → S3 to route traffic"
            : detail,
        planning: isPlanning(n),
      };
    });
  const routes = networkEstimates(project, rates, factor);
  for (const route of routes) {
    const edge = edges.find((e) => e.id === route.id)!;
    const source = items.find((i) => i.id === edge.source),
      target = items.find((i) => i.id === edge.target);
    const charge = (id: string, value: number) => {
      const item = items.find((i) => i.id === id);
      if (item) {
        item.bandwidth += value;
        item.total += value;
      }
    };
    charge(
      source?.id ?? target?.id ?? "",
      route.forwardEgress + route.returnIngress,
    );
    charge(
      target?.id ?? source?.id ?? "",
      route.forwardIngress + route.returnEgress,
    );
    for (const id of new Set([route.source, route.target, route.via])) {
      const node = nodes.find((n) => n.id === id);
      if (node && services[node.data.kind].billing === "network")
        charge(
          id,
          (route.forwardGB + route.returnGB) *
            (unitRates(node, rates).processing ?? 0),
        );
    }
  }
  return {
    items,
    routes,
    total: items.reduce((sum, i) => sum + i.total, 0),
    egressGB,
    downloads,
    apiRequests,
    ingressGB: (w.uploads * factor * w.fileMB) / 1024,
    cached,
  };
}
