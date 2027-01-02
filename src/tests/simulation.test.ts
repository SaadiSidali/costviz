import { expect, it } from "vitest";
import { recovery } from "../components/workspace/Recovery";
import { defaultProfile } from "../config/catalog";
import rates from "../../public/pricing.json";
import { estimate, parseRates, makeProject } from "../models/model";
import { outageImpact, scalingExposure, capacityRange, userCapacity, fullAt, replay, scheduledRate, retryLoad, throughput, parseTrafficCsv, criticalPaths, outageGroups, simulate, trafficAt } from "../utils/canvas/simulation";

it("imports ordered hourly CSV readings and rejects gaps, invalid rates and extra weeks", () => {
  expect(parseTrafficCsv("\uFEFFhour,rps\r\n0,0\r\n1,25.5\n")).toEqual([0,25.5]);
  for (const input of ["", "0,-1", "1,1", "0,NaN", "0,1000000001", "0,1\n0,2",
    Array.from({ length: 169 }, (_, i) => i + ",1").join("\n")])
    expect(() => parseTrafficCsv("hour,rps\n" + input)).toThrow();
});

it("separates regions and groups equivalent zone names without the audience", () => {
  const p = makeProject("aws");
  p.nodes.slice(1).forEach((node, i) => {
    node.data.profile = { ...defaultProfile(node.data.kind), provider: "AWS",
      region: i < 2 ? "us-east-1" : "us-west-2", zone: i === 1 ? "us-east-1a" : "a" };
  });
  const groups = outageGroups(p.nodes);
  expect(groups.get('["AWS","us-east-1","us-east-1a"]')?.ids).toEqual(p.nodes.slice(1, 3).map(n => n.id));
  expect(groups.get('["AWS","us-west-2"]')?.ids).toHaveLength(p.nodes.length - 3);
});

it("reprices API volume independently of users and downloads, including a zero baseline", () => {
  const stack = makeProject("aws");
  stack.workload.users = 0;
  const snapshot = parseRates(rates);
  const projected = estimate(stack, snapshot, 1, 1e8);
  expect(projected.apiRequests).toBe(1e8);
  expect(projected.downloads).toBe(0);
  expect(projected.total).toBeGreaterThan(estimate(stack, snapshot).total);
  expect(stack.workload.users).toBe(0);
});

it("models daily peaks, weekend reductions, launch spikes and growth", () => {
  expect(trafficAt(100, "daily", 18)).toBe(150);
  expect(trafficAt(100, "weekly", 138)).toBe(75);
  expect(trafficAt(100, "launch", 12)).toBe(500);
  expect(trafficAt(100, "launch", 13)).toBe(100);
  expect(trafficAt(100, "viral", 12, 6, 500)).toBe(400);
  expect(trafficAt(100, "viral", 167, 1, 500)).toBe(500);
  expect(trafficAt(0, "viral", 48)).toBe(0);
  expect(trafficAt(100, "growth", 167)).toBe(200);
});

const project = makeProject("aws");
project.edges = [["users", "a"], ["users", "b"], ["a", "c"], ["b", "c"], ["c", "a"]]
  .map(([source, target], i) => ({ source, target, id: String(i) }));

it("only reports lost paths when no independent route survives", () => {
  expect(criticalPaths(project).size).toBe(0);
  const chain = { ...project, edges: project.edges.filter((e) => e.target !== "b") };
  expect(criticalPaths(chain).get("a")).toEqual(["c"]);
});

it("redistributes traffic and distinguishes a lost path from zero demand", () => {
  const { load: oneDown } = simulate(project, 100, {}, new Set(["a"]));
  expect(oneDown.get("b")).toBe(100);
  expect(oneDown.get("c")).toBe(100);
  expect(simulate(project, 100, {}, new Set(["a", "b"])).load.has("c")).toBe(false);
  expect(simulate(project, 0, {}).load.get("c")).toBe(0);
});

it("applies the tighter measured or concurrent limit before forwarding", () => {
  const pool = { concurrency: 3, latency: 200 };
  expect(throughput(pool)).toBe(15);
  expect(throughput({ ...pool, capacity: 10 })).toBe(10);
  expect(throughput({ concurrency: 2 })).toBe(0);
  expect(simulate(project, 100, { a: pool }).load.get("c")).toBe(65);
});

it("cuts one directed link without taking its destination offline", () => {
  const { flows, load } = simulate(project, 100, {}, new Set(), new Set(["2"]));
  expect(flows.get("0")).toBe(50);
  expect(flows.has("2")).toBe(false);
  expect(flows.get("3")).toBe(50);
  expect(load.get("c")).toBe(50);
  expect(flows.has("4")).toBe(false);
  expect(simulate(project, 100, {}).flows.get("2")).toBe(50);
});

it("serves only cacheable reads and preserves the write share across a merge", () => {
  const { load, flows, reads, hits } = simulate(project, 100, {
    a: { hitRate: 100 }, b: { capacity: 25, hitRate: 50 },
  }, undefined, undefined, 80);
  expect(hits.get("a")).toBe(40);
  expect(flows.get("2")).toBe(10);
  expect(reads.get("c")).toBe(10);
  expect(load.get("c")).toBe(25);
  expect(simulate(project, 0, {}).reads.get("c")).toBe(0);
});

it("applies bandwidth and disk limits using decimal KB and averaged I/O", () => {
  const network = { mbps: 8, kb: 100 };
  expect(throughput(network)).toBe(10);
  expect(throughput({ ...network, operations: 4, iops: 32 })).toBe(8);
  expect(throughput({ iops: 32, kb: 10 })).toBe(0);
  expect(simulate(project, 100, { a: network }).load.get("c")).toBe(60);
});

it("accounts for retry attempts before capping and forwarding successful demand", () => {
  const policy = { timeoutPercent: 50, retries: 2 };
  expect(retryLoad(100, policy)).toMatchObject({ attempts: 175, served: 87.5 });
  expect(retryLoad(100, { ...policy, capacity: 120 }).served).toBe(60);
  expect(retryLoad(100, { timeoutPercent: 100, retries: 1 })).toMatchObject({ attempts: 200, served: 0 });
  expect(simulate(project, 200, { a: policy }).load.get("c")).toBe(187.5);
});

it("repeats scheduled traffic daily across the midnight boundary", () => {
  expect([22,23,24,25,26,47].map(hour => scheduledRate(50, hour, 23, 3))).toEqual([0,50,50,50,0,50]);
  expect(scheduledRate(5, 0, 23, 2)).toBe(5);
});

it("replays queued work from the start, preserves reads and discards overflow", () => {
  const rates = (hour: number) => hour === 0 ? 100 : 0;
  const bench = { a: { capacity: 20, queueSize: 36000 } };
  const first = replay(project, rates, 0, bench, 80);
  expect(first.pending.get("a")).toMatchObject({ count: 36000, overflow: 72000 });
  const second = replay(project, rates, 1, bench, 80);
  expect(second.load.get("c")).toBe(10);
  expect(second.reads.get("c")).toBe(8);
  expect(second.pending.size).toBe(0);
  expect(replay(project, rates, 2, bench, 80).load.get("c")).toBe(0);
  expect(replay(project, rates, 0, bench, 80)).toEqual(first);
});

it("takes a full disk offline at the first affected hour and reroutes only the failure scenario", () => {
  const bench = { a: { diskGB: 10, usedGB: 7, growthGB: 2 } };
  expect(fullAt(bench.a)).toBe(2);
  expect(fullAt({ diskGB: 10, usedGB: 10 })).toBe(0);
  expect(fullAt({ diskGB: 10 })).toBe(Infinity);
  const run = (hour: number, disk: boolean) => replay(project, () => 100, hour, bench, 100, undefined, undefined, disk);
  expect(run(1, true).load.get("b")).toBe(50);
  expect(run(2, true).load.get("b")).toBe(100);
  expect(run(2, false).load.get("b")).toBe(50);
});

it("tracks the fastest and slowest active paths and excludes fully cached links", () => {
  const bench = { a: { latency: 50 }, b: { latency: 20 }, c: { latency: 5, transit: 10 } };
  expect(simulate(project, 100, bench).delays.get("c")).toEqual({ min: 35, max: 65 });
  expect(simulate(project, 100, { ...bench, a: { hitRate: 100 } }).delays.get("c")).toEqual({ min: 35, max: 35 });
  expect(simulate(project, 0, bench).delays.has("c")).toBe(false);
});

it("derives CPU and memory limits only from paired measurements", () => {
  const cpu = { cores: 2, cpuMs: 50 };
  expect(throughput(cpu)).toBe(40);
  const memory = { memoryMiB: 128, requestMiB: 16 };
  expect(throughput(memory)).toBe(0);
  const a = { ...cpu, ...memory, latency: 400 };
  expect(throughput(a)).toBe(20);
  expect(simulate(project, 100, { a }).load.get("c")).toBe(70);
});

it("caps database demand and accounts for retries in user capacity", () => {
  const db = { qps: 120, queries: 4, perUser: 0.5 };
  expect(userCapacity({ perUser: 1 })).toBeNull();
  expect(userCapacity(db)).toBe(60);
  expect(userCapacity({ ...db, timeoutPercent: 50, retries: 1 })).toBe(40);
  expect(simulate(project, 100, { a: db }).load.get("c")).toBe(80);
});

it("only applies the low benchmark when the conservative scenario is enabled", () => {
  const bench = { capacity: 50, qps: 80, queries: 2, variation: 25 };
  expect(capacityRange(bench)).toEqual({ low: 30, nominal: 40, high: 50 });
  expect(throughput(bench)).toBe(40);
  expect(simulate(project, 100, { a: { ...bench, conservative: true } }).load.get("c")).toBe(80);
});

it("replays scale-up, warm throughput, scale-down and repeat cold starts", () => {
  const bench = { a: { capacity: 10, target: 100, maxReplicas: 3, startupSeconds: 1800 } };
  const run = (hour: number) => replay(project, i => i === 2 ? 0 : 80, hour, bench, 100);
  expect(run(0).performance.get("a")).toMatchObject({ replicas: 3, starting: 2, served: 20 });
  expect(run(1).load.get("c")).toBe(70);
  expect(run(2).replicas.get("a")).toBe(1);
  expect(run(3).load.get("c")).toBe(60);
  expect(run(0).load.get("c")).toBe(60);
});

it("distinguishes current replica costs from budget exposure at maximum scale", () => {
  const bench = { maxReplicas: 5, replicaRate: 0.5, hourlyBudget: 1 };
  expect(scalingExposure({ maxReplicas: 3, replicaRate: 0.1, hourlyBudget: 0.3 }, 3).warning).toContain("Within");
  expect(scalingExposure(bench, 2)).toEqual({ current: 1, peak: 2.5, warning: "Replica ceiling exceeds budget" });
  expect(scalingExposure(bench, 3).warning).toContain("Current");
  expect(scalingExposure({ ...bench, hourlyBudget: 0 }, 3).warning).toBe("");
});

it("separates recovery objectives and annual downtime exposure", () => {
  const plan = { restore: 30, lag: 5, monthly: 50 };
  expect(recovery(plan, 4, 100, 30, 4)).toMatchObject({
    minutes: 120, exposure: 200, annual: 800, meetsTime: true, meetsData: false,
  });
  expect(recovery(plan, 0, 100, 20, 5)).toMatchObject({ availability: 100, annual: 600, meetsTime: false, meetsData: true });
  expect(recovery(plan, 1e6, 100, 20, 5).availability).toBe(0);
});

it("separates lost service demand from failover traffic without counting recovered dependencies", () => {
  const bench = { a: { perUser: 2 } };
  const healthy = simulate(project, 100, bench);
  const failed = simulate(project, 100, bench, new Set(["a"]));
  expect(outageImpact(healthy, failed, bench)).toEqual([
    { id: "a", lostPath: true, redirected: 0, missing: 50, users: 25 },
    { id: "b", lostPath: false, redirected: 50, missing: 0, users: null },
  ]);
});

it("splits requests, caps bottlenecks and merges parallel traffic without looping", () => {
  const { load } = simulate(project, 100, { a: { capacity: 20 } });
  expect(load.get("a")).toBe(50);
  expect(load.get("c")).toBe(70);
  expect(simulate(project, 100, {}).load.get("c")).toBe(100);
});
